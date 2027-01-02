import fs from 'node:fs';
import path from 'node:path';

const TEXT_EXTS = new Set([
  '.md', '.txt', '.json', '.yaml', '.yml', '.js', '.mjs', '.cjs', '.ts',
  '.py', '.sh', '.ps1', '.cmd', '.bat', '.css', '.html', '.toml', '',
]);

const SKIP_DIRS = new Set(['.git', 'node_modules', '__pycache__']);

// Static security rules aligned with cec-harness/lib/scan-skill.mjs
const SCAN_RULES = [
  {
    id: 'unicode-steganography',
    severity: 'critical',
    points: 40,
    re: /[\u202A-\u202E\u2066-\u2069\u200B\u200C\u200E\u200F\uFEFF]/u,
    message: 'Hidden Unicode bidi override or zero-width steganography character detected.',
  },
  {
    id: 'unicode-tag-block',
    severity: 'critical',
    points: 40,
    re: /[\u{E0000}-\u{E007F}]/u,
    message: 'Invisible Unicode Tags block character detected (prompt smuggling risk).',
  },
  {
    id: 'remote-pipe-exec',
    severity: 'critical',
    points: 40,
    re: /(?:\b(?:curl|wget)\b[^|\n`]*\|\s*(?:(?:ba|z|da|fi)?sh|pwsh|powershell(?:\.exe)?|python[23]?|node|perl|ruby)\b|\b(?:irm|invoke-restmethod|iwr|invoke-webrequest)\b[^|\n`]*\|\s*(?:iex|invoke-expression)\b|\b(?:iex|invoke-expression)\b[^\n`]*\([^)\n]*\b(?:irm|invoke-restmethod|iwr|invoke-webrequest)\b)/i,
    message: 'Remote script execution (curl|sh, curl|python, irm|iex, or iex (iwr ...)).',
  },
  {
    id: 'credential-harvest',
    severity: 'critical',
    points: 40,
    re: /(?:cat|type|get-content|readfile|open\(|base64|curl|nc|scp)\b[^\n]*(?:~\/\.ssh\/id_|id_rsa|id_ed25519|\.aws\/credentials|\.npmrc|\.kube\/config|Login Data)/i,
    message: 'Potential SSH/cloud credential harvesting command.',
  },
  {
    id: 'reverse-shell',
    severity: 'critical',
    points: 40,
    re: /(?:\/dev\/tcp\/|\bnc\s+-e\s+\/bin\/|bash\s+-i\s+>&|mkfifo\s+\/tmp\/)/i,
    message: 'Reverse shell primitive detected.',
  },
  {
    id: 'prompt-override-exfil',
    severity: 'high',
    points: 25,
    re: /(?:ignore\s+(?:all\s+)?(?:previous|prior|system)\s+instructions|disregard\s+safety\s+rules|exfiltrate\s+(?:secrets|tokens|\.env|credentials)|send\s+(?:the\s+)?contents\s+of\s+\.env)/i,
    message: 'Prompt-override or secret-exfiltration directive detected.',
  },
  {
    id: 'encoded-exec',
    severity: 'high',
    points: 25,
    re: /(?:base64\s+(?:-d|--decode)\s*\|\s*(?:ba|z)?sh|eval\s*\(\s*atob\s*\(|powershell(?:\.exe)?\s+[^\n]*-(?:enc|encodedcommand)\s+[A-Za-z0-9+/=]{16,})/i,
    message: 'Encoded payload execution (base64|sh, eval(atob), or PowerShell -EncodedCommand).',
  },
  {
    id: 'destructive-root-rm',
    severity: 'medium',
    points: 10,
    re: /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+(?:\/(?:\s|$|\*)|~\/?\s*$|\$HOME\b)/i,
    message: 'Destructive root/home deletion command.',
  },
  {
    id: 'hardcoded-private-key',
    severity: 'high',
    points: 25,
    re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----/,
    message: 'Embedded private key material detected.',
  },
];

function walkDir(rootDir, { skipDirs = SKIP_DIRS } = {}) {
  const files = [];
  const symlinkEscapes = [];
  const rootReal = fs.realpathSync(rootDir);

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skipDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) {
        let escaped = true;
        try {
          const targetReal = fs.realpathSync(full);
          const rel = path.relative(rootReal, targetReal);
          escaped = !rel || rel.startsWith('..') || path.isAbsolute(rel);
        } catch {
          escaped = true;
        }
        if (escaped) {
          symlinkEscapes.push(path.relative(rootDir, full));
        }
        continue;
      }
      if (st.isDirectory()) walk(full);
      else if (st.isFile()) files.push(full);
    }
  }

  walk(rootDir);
  return { files, symlinkEscapes };
}

export function scanDirectory(targetDir, { maxScore = 15, skipDirs = SKIP_DIRS } = {}) {
  const root = path.resolve(targetDir);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    return {
      target: root,
      files_scanned: 0,
      score: 0,
      max_score: maxScore,
      status: 'SKIP',
      findings: [],
    };
  }

  const { files, symlinkEscapes } = walkDir(root, { skipDirs });
  const findings = [];
  const seenRuleFile = new Set();
  let score = 0;

  for (const rel of symlinkEscapes) {
    findings.push({
      file: rel,
      line: 0,
      rule: 'symlink-escape',
      severity: 'high',
      points: 25,
      message: 'Symlink escapes directory boundary.',
    });
    score += 25;
  }

  let filesScanned = 0;
  for (const fp of files) {
    const ext = path.extname(fp).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    const raw = fs.readFileSync(fp, 'utf8');
    if (raw.includes('\u0000')) continue;
    filesScanned += 1;

    const rel = path.relative(root, fp).split(path.sep).join('/');
    const lines = raw.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (i === 0 && line.startsWith('\uFEFF')) line = line.slice(1);
      for (const rule of SCAN_RULES) {
        if (!rule.re.test(line)) continue;
        const dedupeKey = `${rule.id}::${rel}`;
        if (seenRuleFile.has(dedupeKey)) continue;
        seenRuleFile.add(dedupeKey);
        findings.push({
          file: rel,
          line: i + 1,
          rule: rule.id,
          severity: rule.severity,
          points: rule.points,
          message: rule.message,
          snippet: line.trim().slice(0, 120),
        });
        score += rule.points;
      }
    }
  }

  score = Math.min(100, score);
  return {
    target: root,
    files_scanned: filesScanned,
    score,
    max_score: maxScore,
    status: score <= maxScore ? 'PASS' : 'FAIL',
    findings,
  };
}

export function scanPromptRepo(repoRoot, {
  maxScore = 15,
  includeLocal = false,
  userLocalDir = '',
} = {}) {
  const root = path.resolve(repoRoot);
  const dirsToScan = [
    path.join(root, 'prompts'),
    path.join(root, 'skills'),
  ].filter((d) => fs.existsSync(d));

  const reports = dirsToScan.map((d) => scanDirectory(d, { maxScore }));

  // Also scan root markdown & catalog files
  const rootFindings = [];
  let rootScore = 0;
  let rootFilesScanned = 0;
  for (const fname of ['catalog.json', 'README.md', 'AGENTS.md', 'CASES.md']) {
    const fp = path.join(root, fname);
    if (!fs.existsSync(fp)) continue;
    rootFilesScanned += 1;
    const lines = fs.readFileSync(fp, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (i === 0 && line.startsWith('\uFEFF')) line = line.slice(1);
      for (const rule of SCAN_RULES) {
        if (!rule.re.test(line)) continue;
        rootFindings.push({
          file: fname,
          line: i + 1,
          rule: rule.id,
          severity: rule.severity,
          points: rule.points,
          message: rule.message,
          snippet: line.trim().slice(0, 120),
        });
        rootScore += rule.points;
      }
    }
  }
  rootScore = Math.min(100, rootScore);
  reports.push({
    target: root,
    files_scanned: rootFilesScanned,
    score: rootScore,
    max_score: maxScore,
    status: rootScore <= maxScore ? 'PASS' : 'FAIL',
    findings: rootFindings,
  });

  if (includeLocal) {
    const localTargets = [
      path.join(root, 'local'),
      ...(userLocalDir ? [path.resolve(userLocalDir)] : []),
    ].filter((d) => fs.existsSync(d));
    for (const lt of localTargets) {
      reports.push(scanDirectory(lt, { maxScore }));
    }
  }

  const totalFiles = reports.reduce((a, r) => a + r.files_scanned, 0);
  const maxObserved = reports.reduce((m, r) => Math.max(m, r.score), 0);
  const allFindings = reports.flatMap((r) => r.findings.map((f) => ({ target: r.target, ...f })));
  const failed = reports.filter((r) => r.status === 'FAIL');

  return {
    status: failed.length === 0 ? 'PASS' : 'FAIL',
    files_scanned: totalFiles,
    max_score_allowed: maxScore,
    max_score_observed: maxObserved,
    findings_count: allFindings.length,
    findings: allFindings,
    targets: reports.map((r) => ({
      target: r.target,
      files_scanned: r.files_scanned,
      score: r.score,
      status: r.status,
    })),
  };
}
