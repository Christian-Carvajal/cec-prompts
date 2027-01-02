import fs from 'node:fs';
import path from 'node:path';
import { extractPromptBody, listSlotsInBody } from './extract.mjs';
import { defaultUserLocalDir, repoLocalDir } from './overlay.mjs';
import { scanDirectory } from './scanner.mjs';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SENSITIVE_PUBLIC_RE = /(?:[a-z]:[\\/]+users[\\/]|\/(?:home|users)\/|file:\/\/|gh[pousr]_[a-z0-9]{30,}|sk-[a-z0-9_-]{32,}|-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----|https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$))/i;
const SENSITIVE_LOCAL_RE = /(?:gh[pousr]_[a-z0-9]{30,}|sk-[a-z0-9_-]{32,}|-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----)/i;
const EM_DASH_RE = /\u2014/;

const CONFLICTING_LEAD_PAIRS = [
  ['frontend-design', 'impeccable'],
  ['frontend-design', 'hallmark'],
];

const BANNED_SKILL_TOKENS = [
  /\bnavigate\.py\b/,
  /\binspector\.py\b/,
  /\bwrite_to_file\b/,
  /\breplace_file_content\b/,
  /^## Initial Response$/m,
];

function validSource(source) {
  if (!source || typeof source !== 'object') return false;
  const { label, url } = source;
  if (typeof label !== 'string' || !label.trim() || /[\[\]\r\n]/.test(label)) return false;
  if (typeof url !== 'string' || /[\s\\()]/.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && Boolean(parsed.hostname) &&
      parsed.hostname.includes('.') && (parsed.port === '' || parsed.port === '443');
  } catch {
    return false;
  }
}

function readConfinedFile(root, relPath, { checkPublicSensitive = true } = {}) {
  const full = path.resolve(root, relPath);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    throw new Error(`Missing file: ${relPath}`);
  }
  const rootReal = fs.realpathSync(root);
  const fileReal = fs.realpathSync(full);
  const rel = path.relative(rootReal, fileReal);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path escapes root: ${relPath}`);
  }
  const text = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  if (checkPublicSensitive && SENSITIVE_PUBLIC_RE.test(text)) {
    throw new Error(`Sensitive or local-path content detected in ${relPath}`);
  }
  if (!checkPublicSensitive && SENSITIVE_LOCAL_RE.test(text)) {
    throw new Error(`Embedded secret/key detected in local file ${relPath}`);
  }
  return text;
}

function checkLocalLinks(root, relPath, text, errors) {
  const stripped = text.replace(/```[\s\S]*?```/g, '');
  const re = /\]\(([^)]+)\)/g;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    const link = m[1].trim();
    if (!link || link.startsWith('https://') || link.startsWith('#')) continue;
    const clean = link.split('#')[0].split('?')[0];
    if (!clean) continue;
    const target = path.resolve(path.dirname(path.join(root, relPath)), clean);
    const rel = path.relative(root, target);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      errors.push(`Broken local link in ${relPath} -> ${link}`);
    }
  }
}

function validateBridgeMetadata(row, errors) {
  const b = row.bridge;
  if (!b || typeof b !== 'object') {
    errors.push(`Missing bridge metadata for ${row.id}`);
    return;
  }
  if (![1, 2, 3, 4].includes(b.tier)) {
    errors.push(`Invalid bridge.tier for ${row.id}`);
  }
  if (typeof b.lead_skill !== 'string' || !b.lead_skill.trim()) {
    errors.push(`Missing bridge.lead_skill for ${row.id}`);
  }
  const specs = Array.isArray(b.specialist_skills) ? b.specialist_skills : [];
  if (specs.length > 2) {
    errors.push(`bridge.specialist_skills exceeds max 2 for ${row.id} (${specs.length})`);
  }
  const allSkills = new Set([b.lead_skill, ...specs]);
  for (const [a, c] of CONFLICTING_LEAD_PAIRS) {
    if (allSkills.has(a) && allSkills.has(c)) {
      errors.push(`Conflicting lead skills (${a} + ${c}) in single stage for ${row.id}`);
    }
  }
  if (b.phases !== undefined) {
    if (!Array.isArray(b.phases) || b.phases.length === 0) {
      errors.push(`Invalid bridge.phases for ${row.id} (expected non-empty array)`);
    } else {
      for (let i = 0; i < b.phases.length; i++) {
        const ph = b.phases[i];
        if (!ph || typeof ph !== 'object') {
          errors.push(`Invalid bridge.phases[${i}] for ${row.id}`);
          continue;
        }
        if (typeof ph.name !== 'string' || !ph.name.trim()) {
          errors.push(`Missing bridge.phases[${i}].name for ${row.id}`);
        }
        if (typeof ph.lead_skill !== 'string' || !ph.lead_skill.trim()) {
          errors.push(`Missing bridge.phases[${i}].lead_skill for ${row.id}`);
        }
        const phSpecs = Array.isArray(ph.specialist_skills) ? ph.specialist_skills : [];
        if (phSpecs.length > 2) {
          errors.push(`bridge.phases[${i}].specialist_skills exceeds max 2 for ${row.id} (${phSpecs.length})`);
        }
        const phSkills = new Set([ph.lead_skill, ...phSpecs]);
        for (const [a, c] of CONFLICTING_LEAD_PAIRS) {
          if (phSkills.has(a) && phSkills.has(c)) {
            errors.push(`Conflicting lead skills (${a} + ${c}) in bridge.phases[${i}] for ${row.id}`);
          }
        }
      }
    }
  }
}

function validateCompanionSkill(root, errors) {
  const skillDir = path.join(root, 'skills', 'cec-prompts');
  const skillMd = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMd)) {
    errors.push('Missing companion skill: skills/cec-prompts/SKILL.md');
    return;
  }
  const raw = fs.readFileSync(skillMd, 'utf8');
  const bytes = Buffer.byteLength(raw, 'utf8');
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    errors.push('skills/cec-prompts/SKILL.md missing YAML frontmatter');
    return;
  }
  const fm = fmMatch[1];
  const nameMatch = fm.match(/^name:\s*(.+)$/m);
  const name = nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : '';
  if (name !== 'cec-prompts') {
    errors.push(`skills/cec-prompts/SKILL.md name "${name}" != "cec-prompts"`);
  }
  const descMatch = fm.match(/^description:\s*(.+)$/m);
  const desc = descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, '') : '';
  if (!desc || desc.length > 180) {
    errors.push(`skills/cec-prompts/SKILL.md description length (${desc.length}) must be 1..180 chars`);
  }
  if (bytes > 10240) {
    errors.push(`skills/cec-prompts/SKILL.md body (${bytes} bytes) exceeds 10240-byte active cap`);
  }
  if (EM_DASH_RE.test(raw)) {
    errors.push('Em-dash detected in skills/cec-prompts/SKILL.md');
  }
  if (SENSITIVE_PUBLIC_RE.test(raw)) {
    errors.push('Sensitive or hardcoded user path detected in skills/cec-prompts/SKILL.md');
  }
  for (const re of BANNED_SKILL_TOKENS) {
    if (re.test(raw)) {
      errors.push(`Banned skill token (${re}) found in skills/cec-prompts/SKILL.md`);
    }
  }
  const scan = scanDirectory(skillDir, { maxScore: 0 });
  if (scan.status === 'FAIL') {
    errors.push(`skills/cec-prompts/ failed static security scan (score ${scan.score}/100)`);
  }
}

function validateLocalLayer(layerDir, layerName, errors) {
  const dir = path.resolve(layerDir);
  const catPath = path.join(dir, 'catalog.json');
  if (!fs.existsSync(catPath)) return { layer: layerName, root: dir, count: 0 };

  let rows;
  try {
    rows = JSON.parse(fs.readFileSync(catPath, 'utf8'));
  } catch (e) {
    errors.push(`Invalid JSON in ${layerName} catalog.json: ${e.message}`);
    return { layer: layerName, root: dir, count: 0 };
  }

  if (!Array.isArray(rows)) {
    errors.push(`${layerName} catalog.json must be an array`);
    return { layer: layerName, root: dir, count: 0 };
  }

  const seenIds = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !SLUG_RE.test(String(row.id || ''))) {
      errors.push(`Invalid local prompt ID in ${layerName}: ${row?.id}`);
      continue;
    }
    if (seenIds.has(row.id)) {
      errors.push(`Duplicate local ID "${row.id}" in ${layerName}`);
      continue;
    }
    seenIds.add(row.id);

    if (typeof row.path !== 'string' || !row.path.trim()) {
      errors.push(`Missing path for local prompt ${row.id}`);
      continue;
    }
    try {
      const text = readConfinedFile(dir, row.path, { checkPublicSensitive: false });
      const body = extractPromptBody(text, `${layerName}:${row.path}`);
      if (Array.isArray(row.slots) && row.slots.length > 0) {
        const bodyKeys = new Set(listSlotsInBody(body).map((s) => s.key));
        for (const s of row.slots) {
          if (!bodyKeys.has(s)) {
            errors.push(`Local prompt ${row.id} declares slot "${s}" missing from prompt body`);
          }
        }
      }
    } catch (e) {
      errors.push(e.message);
    }
  }

  const scan = scanDirectory(dir, { maxScore: 15 });
  if (scan.status === 'FAIL') {
    errors.push(`Local layer ${layerName} failed security scan (score ${scan.score}/100)`);
  }

  return { layer: layerName, root: dir, count: rows.length };
}

export function validateLibrary(repoRoot, {
  includeLocal = false,
  userLocalDir = defaultUserLocalDir(),
} = {}) {
  const root = path.resolve(repoRoot);
  const errors = [];
  const warnings = [];

  let rows = [];
  try {
    const rawCat = readConfinedFile(root, 'catalog.json', { checkPublicSensitive: true });
    rows = JSON.parse(rawCat);
  } catch (e) {
    return { status: 'FAIL', prompt_count: 0, categories_count: 0, errors: [e.message], warnings };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { status: 'FAIL', prompt_count: 0, categories_count: 0, errors: ['Empty catalog.json'], warnings };
  }

  const requiredStringFields = ['id', 'title', 'category', 'path', 'inputs', 'mode', 'origin', 'deliverable', 'check'];
  const seenIds = new Set();
  const seenTitles = new Set();
  const seenPaths = new Set();

  for (const row of rows) {
    if (!row || typeof row !== 'object') {
      errors.push('Non-object entry in catalog.json');
      continue;
    }
    for (const f of requiredStringFields) {
      if (typeof row[f] !== 'string' || !row[f].trim()) {
        errors.push(`Incomplete catalog entry (${row.id || 'unknown'}): missing ${f}`);
      }
    }
    const slug = row.id;
    if (!SLUG_RE.test(slug)) errors.push(`Invalid ID slug: ${slug}`);
    const expectedFilename = slug === 'resume' ? 'resume-work' : slug;
    if (!new RegExp(`^prompts/[a-z0-9]+(?:-[a-z0-9]+)*/${expectedFilename}\\.md$`).test(row.path)) {
      errors.push(`Bad path for ${slug}: ${row.path}`);
    }
    if (!['task', 'interactive', 'multi-stage'].includes(row.mode)) {
      errors.push(`Unknown mode for ${slug}: ${row.mode}`);
    }
    if (!['original', 'adapted-promptwicket'].includes(row.origin)) {
      errors.push(`Invalid origin for ${slug}: ${row.origin}`);
    }
    if (!validSource(row.source)) {
      errors.push(`Invalid source URL/label for ${slug}`);
    }
    if (!Array.isArray(row.slots) || row.slots.length === 0) {
      errors.push(`Missing slots array for ${slug}`);
    }
    if (!Array.isArray(row.tags) || row.tags.length === 0) {
      errors.push(`Missing tags array for ${slug}`);
    }
    if (!row.intent || !Array.isArray(row.intent.triggers) || row.intent.triggers.length === 0) {
      errors.push(`Missing intent.triggers for ${slug}`);
    }
    validateBridgeMetadata(row, errors);

    if (seenIds.has(slug)) errors.push(`Duplicate id: ${slug}`);
    if (seenTitles.has(row.title)) errors.push(`Duplicate title: ${row.title}`);
    if (seenPaths.has(row.path)) errors.push(`Duplicate path: ${row.path}`);
    seenIds.add(slug);
    seenTitles.add(row.title);
    seenPaths.add(row.path);
  }

  // Read root docs
  const pages = {};
  for (const doc of ['README.md', 'AGENTS.md', 'CASES.md', 'ATTRIBUTIONS.md']) {
    try {
      const txt = readConfinedFile(root, doc, { checkPublicSensitive: true });
      pages[doc] = txt;
      if (EM_DASH_RE.test(txt)) errors.push(`Em-dash detected in ${doc}`);
    } catch (e) {
      errors.push(e.message);
    }
  }

  const rootReadme = pages['README.md'] || '';
  const groups = new Map();
  const bodies = new Set();
  const procedures = new Map();

  for (const row of rows) {
    if (!row.path) continue;
    const parts = row.path.split('/');
    const filename = parts[parts.length - 1];
    const folder = parts.slice(0, -1).join('/');
    const catReadmeRel = `${folder}/README.md`;

    if (!pages[catReadmeRel]) {
      try {
        const cTxt = readConfinedFile(root, catReadmeRel, { checkPublicSensitive: true });
        pages[catReadmeRel] = cTxt;
        if (EM_DASH_RE.test(cTxt)) errors.push(`Em-dash detected in ${catReadmeRel}`);
      } catch (e) {
        errors.push(e.message);
        continue;
      }
    }

    if (!groups.has(row.category)) groups.set(row.category, folder);
    else if (groups.get(row.category) !== folder) {
      errors.push(`Category folder mismatch for ${row.path}`);
    }

    if (!rootReadme.includes(`[${row.category}](${catReadmeRel})`)) {
      errors.push(`Missing category link [${row.category}](${catReadmeRel}) in README.md`);
    }
    if (!pages[catReadmeRel].includes(`# ${row.category}`)) {
      errors.push(`Missing heading "# ${row.category}" in ${catReadmeRel}`);
    }
    if (!rootReadme.includes(`[${row.title}](${row.path})`)) {
      errors.push(`Missing prompt entry [${row.title}](${row.path}) in README.md`);
    }
    if (!pages[catReadmeRel].includes(`[${row.title}](${filename})`)) {
      errors.push(`Missing prompt entry [${row.title}](${filename}) in ${catReadmeRel}`);
    }

    let text;
    try {
      text = readConfinedFile(root, row.path, { checkPublicSensitive: true });
    } catch (e) {
      errors.push(e.message);
      continue;
    }
    pages[row.path] = text;

    if (EM_DASH_RE.test(text)) {
      errors.push(`Em-dash detected in ${row.path}`);
    }

    let body;
    try {
      body = extractPromptBody(text, row.path);
    } catch (e) {
      errors.push(e.message);
      continue;
    }

    const idx = text.indexOf(body);
    const before = text.slice(0, idx);
    const after = text.slice(idx + body.length);

    if (
      !before.includes(`\n# ${row.title}`) ||
      !before.includes('**Bring** ') ||
      !before.includes('**Example brief**\n\n> ') ||
      !before.includes('## Copy this prompt') ||
      !after.includes('## What a useful answer looks like\n\n')
    ) {
      errors.push(`Incomplete page structure in ${row.path}`);
    }

    if (row.source && body.includes(row.source.url)) {
      errors.push(`Source URL must not appear inside prompt body in ${row.path}`);
    }
    if (row.source) {
      const link = `[${row.source.label}](${row.source.url})`;
      const note = after.split('## Why this check matters\n\n')[1] || '';
      if (!note.includes(link) || !note.replace(link, '').trim()) {
        errors.push(`Source note mismatch in ${row.path}`);
      }
    }

    // Numbered step order check
    const stageNums = [...body.matchAll(/^([1-9]\d*)\. [^\n]+\n\n/gm)].map((m) => Number(m[1]));
    const expectedSeq = stageNums.map((_, i) => i + 1);
    if (JSON.stringify(stageNums) !== JSON.stringify(expectedSeq)) {
      errors.push(`Out-of-order numbered workflow steps in ${row.path}`);
    }

    // Interactive pause check
    if (row.mode === 'interactive') {
      const firstPara = body.split('\n\n')[0] || '';
      if (!/\b(?:wait|pause)\b/i.test(firstPara)) {
        errors.push(`Missing wait/pause instruction in interactive prompt ${row.path}`);
      }
    }

    if (!body.includes(row.check)) {
      errors.push(`Missing catalog check verbatim inside prompt body in ${row.path}`);
    }

    if (row.mode !== 'multi-stage' && !body.includes(row.deliverable)) {
      errors.push(`Missing deliverable verbatim inside prompt body in ${row.path}`);
    }

    // Named [key: hint] slot parity check
    const bodySlots = listSlotsInBody(body);
    const bodySlotKeys = new Set(bodySlots.map((s) => s.key));
    for (const s of (row.slots || [])) {
      if (!bodySlotKeys.has(s)) {
        errors.push(`Catalog slot "${s}" missing as [${s}: ...] in ${row.path}`);
      }
    }
    for (const s of bodySlotKeys) {
      if (!(row.slots || []).includes(s)) {
        errors.push(`Undeclared slot "[${s}: ...]" in ${row.path} (add to catalog.json slots)`);
      }
    }

    // Anti-duplication paragraph overlap check
    const paras = new Set(
      body
        .split('\n\n')
        .map((p) => p.toLowerCase().replace(/\s+/g, ' ').trim())
        .filter((p) => p.split(' ').length >= 25)
    );
    if (paras.size < 3) {
      errors.push(`Insufficient instructional depth (<3 paragraphs >=25 words) in ${row.path}`);
    }
    for (const [prevPath, prevParas] of procedures.entries()) {
      let shared = 0;
      for (const p of paras) if (prevParas.has(p)) shared += 1;
      if (shared >= 3 && shared * 2 >= Math.min(paras.size, prevParas.size)) {
        errors.push(`Duplicate workflow overlap between ${row.path} and ${prevPath}`);
      }
    }
    if (bodies.has(body)) {
      errors.push(`Identical prompt body detected in ${row.path}`);
    }
    bodies.add(body);
    procedures.set(row.path, paras);
  }

  // Check unlisted Markdown files under prompts/
  const promptsDir = path.join(root, 'prompts');
  const actualPromptFiles = new Set();
  if (fs.existsSync(promptsDir)) {
    function walkPrompts(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkPrompts(full);
        else if (entry.isFile() && entry.name.endsWith('.md')) {
          actualPromptFiles.add(path.relative(root, full).split(path.sep).join('/'));
        }
      }
    }
    walkPrompts(promptsDir);
  }
  const indexedPromptFiles = new Set(Object.keys(pages).filter((p) => p.startsWith('prompts/')));
  for (const actual of actualPromptFiles) {
    if (!indexedPromptFiles.has(actual)) {
      errors.push(`Unlisted Markdown file under prompts/: ${actual}`);
    }
  }

  // Check local links across all pages
  for (const [relPath, txt] of Object.entries(pages)) {
    checkLocalLinks(root, relPath, txt, errors);
  }

  // Self-lint companion skill
  validateCompanionSkill(root, errors);

  const localLayers = [];
  if (includeLocal) {
    localLayers.push(validateLocalLayer(userLocalDir, 'user_local', errors));
    localLayers.push(validateLocalLayer(repoLocalDir(root), 'repo_local', errors));
  }

  return {
    status: errors.length === 0 ? 'PASS' : 'FAIL',
    prompt_count: rows.length,
    categories_count: groups.size,
    ...(includeLocal ? { local_layers: localLayers } : {}),
    errors,
    warnings,
  };
}
