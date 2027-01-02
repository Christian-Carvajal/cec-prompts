import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_CLI_PROBES = [
  'cec', 'node', 'git', 'gh', 'rg', 'sg', 'uv', 'ruff', 'biome', 'esbuild', 'cargo', 'python', 'pytest',
  'ffmpeg', 'ffprobe', 'auto-editor', 'whisper-ctranslate2',
];

function extractFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return { name: '', description: '', dmi: false };
  const fm = m[1];
  const nameMatch = fm.match(/^name:\s*(.+)$/m);
  const dmi = /^disable-model-invocation:\s*true\s*$/m.test(fm);
  let desc = '';
  const descIdx = fm.search(/^description:/m);
  if (descIdx !== -1) {
    const rest = fm.slice(descIdx + 'description:'.length);
    const lines = rest.split(/\r?\n/);
    const first = lines[0].trim();
    if (first && !['>', '>-', '|', '|-'].includes(first)) {
      desc = first.replace(/^["']|["']$/g, '');
    } else {
      const collected = [];
      for (let i = 1; i < lines.length; i++) {
        if (/^\s+/.test(lines[i])) collected.push(lines[i].trim());
        else break;
      }
      desc = collected.join(' ');
    }
  }
  return {
    name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : '',
    description: desc.trim(),
    dmi,
  };
}

/**
 * Pure Node.js PATH + PATHEXT index (0 subprocess spawns, 1 readdir per PATH dir, <20ms cross-platform).
 */
export function probeClisOnPath(binNames, { env = process.env, platform = process.platform } = {}) {
  const pathVal = env.PATH || env.Path || '';
  const dirs = [...new Set(pathVal.split(path.delimiter).filter(Boolean))];
  const exts = platform === 'win32'
    ? (env.PATHEXT || '.EXE;.CMD;.BAT;.COM;.MJS').split(';').map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [''];

  const found = {};
  const remaining = new Set(binNames);

  for (const dir of dirs) {
    if (remaining.size === 0) break;
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    const lowerMap = new Map();
    for (const n of names) {
      const low = n.toLowerCase();
      if (!lowerMap.has(low)) lowerMap.set(low, n);
    }
    for (const binName of [...remaining]) {
      const lowBin = binName.toLowerCase();
      const hasExt = path.extname(lowBin).length > 0;
      const candidates = hasExt ? [lowBin] : exts.map((ext) => lowBin + ext);
      for (const cand of candidates) {
        const actual = lowerMap.get(cand);
        if (!actual) continue;
        const full = path.join(dir, actual);
        if (isFileSafe(full)) {
          found[binName] = full;
          remaining.delete(binName);
          break;
        }
      }
    }
  }
  return found;
}

export function findCliOnPath(binName, opts = {}) {
  return probeClisOnPath([binName], opts)[binName] || null;
}

function isFileSafe(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

export function discoverSkillRoots({ skillsRoot = '', cwd = process.cwd(), homeDir = os.homedir() } = {}) {
  const candidates = [];
  if (skillsRoot) {
    candidates.push(path.resolve(skillsRoot));
  } else {
    if (process.env.CEC_SKILLS_DIR) candidates.push(path.resolve(process.env.CEC_SKILLS_DIR));
    candidates.push(path.join(homeDir, '.gemini', 'config', 'skills'));
    candidates.push(path.join(homeDir, '.claude', 'skills'));
    candidates.push(path.join(homeDir, '.codex', 'skills'));
    candidates.push(path.join(cwd, '.agents', 'skills'));
    candidates.push(path.join(cwd, '.claude', 'skills'));
  }

  const seen = new Set();
  const existing = [];
  for (const dir of candidates) {
    const key = dir.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (fs.existsSync(dir)) {
      try {
        if (fs.statSync(dir).isDirectory()) existing.push(dir);
      } catch {
        // ignore unreadable dir
      }
    }
  }
  return existing;
}

export function scanInstalledSkills(roots) {
  const skills = new Map();
  for (const root of roots) {
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      const skillDir = path.join(root, entry.name);
      const skillMd = path.join(skillDir, 'SKILL.md');
      if (!isFileSafe(skillMd)) continue;
      try {
        const raw = fs.readFileSync(skillMd, 'utf8');
        const fm = extractFrontmatter(raw);
        const name = fm.name || entry.name;
        if (!skills.has(name)) {
          skills.set(name, {
            name,
            dir: entry.name,
            root,
            path: skillMd,
            description: fm.description,
            dmi: fm.dmi,
          });
        }
      } catch {
        // skip unreadable skill
      }
    }
  }
  return skills;
}

/**
 * Read MCP server NAMES ONLY (strict privacy guarantee: never reads env, tokens, headers, or args).
 */
export function scanMcpServerNames({ mcpConfigPath = '', cwd = process.cwd(), homeDir = os.homedir() } = {}) {
  const candidates = [];
  if (mcpConfigPath) {
    candidates.push(path.resolve(mcpConfigPath));
  } else {
    if (process.env.CEC_MCP_CONFIG) candidates.push(path.resolve(process.env.CEC_MCP_CONFIG));
    candidates.push(path.join(homeDir, '.gemini', 'config', 'mcp_config.json'));
    candidates.push(path.join(cwd, '.mcp.json'));
  }

  const names = new Set();
  const sources = [];

  for (const fp of candidates) {
    if (!isFileSafe(fp)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const serversObj = parsed?.mcpServers || parsed?.servers || {};
      if (serversObj && typeof serversObj === 'object') {
        const keys = Object.keys(serversObj);
        for (const k of keys) names.add(k);
        sources.push({ file: fp, count: keys.length });
      }
    } catch {
      // ignore invalid JSON
    }
  }

  return {
    servers: Array.from(names).sort(),
    sources,
  };
}

export function detectCecHarness({ repoRoot = '', homeDir = os.homedir() } = {}) {
  const candidates = [];
  if (process.env.CEC_HARNESS_DIR) {
    candidates.push(path.join(path.resolve(process.env.CEC_HARNESS_DIR), 'bin', 'cec.mjs'));
  }
  if (repoRoot) {
    candidates.push(path.resolve(repoRoot, '..', 'cec-harness', 'bin', 'cec.mjs'));
  }
  candidates.push(path.join(homeDir, '.gemini', 'config', 'bin', 'cec.mjs'));

  for (const c of candidates) {
    if (isFileSafe(c)) return { installed: true, bin: c };
  }
  const onPath = findCliOnPath('cec');
  if (onPath) return { installed: true, bin: onPath };
  return { installed: false, bin: null };
}

export function scanLocalEnvironment({
  repoRoot = '',
  skillsRoot = '',
  mcpConfigPath = '',
  cwd = process.cwd(),
  homeDir = os.homedir(),
} = {}) {
  const t0 = performance.now();
  const skillRoots = discoverSkillRoots({ skillsRoot, cwd, homeDir });
  const skillsMap = scanInstalledSkills(skillRoots);
  const mcp = scanMcpServerNames({ mcpConfigPath, cwd, homeDir });
  const cecHarness = detectCecHarness({ repoRoot, homeDir });

  const clis = probeClisOnPath(DEFAULT_CLI_PROBES);
  if (cecHarness.installed && !clis.cec) {
    clis.cec = cecHarness.bin;
  }

  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  const skillList = Array.from(skillsMap.values()).sort((a, b) => a.name.localeCompare(b.name));

  return {
    elapsed_ms: elapsedMs,
    cec_harness: cecHarness,
    skill_roots: skillRoots,
    skills_count: skillList.length,
    active_skills_count: skillList.filter((s) => !s.dmi).length,
    dmi_skills_count: skillList.filter((s) => s.dmi).length,
    skills: skillList,
    skills_map: skillsMap,
    mcp_servers: mcp.servers,
    mcp_sources: mcp.sources,
    clis,
  };
}

/**
 * Dynamic fallback matcher for users who do NOT have cec-harness skills installed:
 * matches locally installed skills by token overlap across name + description.
 */
export function fuzzyMatchLocalSkills(entry, skillsMap, { exclude = new Set(), limit = 2 } = {}) {
  const targetTokens = new Set(
    `${entry.id} ${entry.title} ${entry.category} ${(entry.tags || []).join(' ')}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );

  const scored = [];
  for (const skill of skillsMap.values()) {
    if (exclude.has(skill.name) || skill.name === 'cec-prompts' || skill.name === 'task-skill-router') {
      continue;
    }
    const hay = `${skill.name} ${skill.description}`.toLowerCase();
    let hits = 0;
    for (const tok of targetTokens) {
      if (hay.includes(tok)) hits += 1;
    }
    if (hits >= 2) {
      scored.push({ skill, hits });
    }
  }

  scored.sort((a, b) => b.hits - a.hits || a.skill.name.localeCompare(b.skill.name));
  return scored.slice(0, limit).map((s) => s.skill);
}
