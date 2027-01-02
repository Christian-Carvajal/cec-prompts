import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function defaultPointerPath(homeDir = os.homedir()) {
  return path.join(homeDir, '.cec', 'prompts.config.json');
}

export function defaultSkillsTarget(homeDir = os.homedir()) {
  if (process.env.CEC_SKILLS_DIR) return path.resolve(process.env.CEC_SKILLS_DIR);
  return path.join(homeDir, '.gemini', 'config', 'skills');
}

function applySkillMode(skillRaw, mode) {
  const eol = skillRaw.includes('\r\n') ? '\r\n' : '\n';
  const m = skillRaw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return skillRaw;
  let fm = m[1]
    .split(/\r?\n/)
    .filter((line) => !/^disable-model-invocation:\s*(?:true|false)\s*$/i.test(line))
    .join(eol);
  if (mode === 'dmi') {
    fm = fm.trimEnd() + eol + 'disable-model-invocation: true';
  }
  return `---${eol}${fm}${eol}---` + skillRaw.slice(m[0].length);
}

function syncSiblingInventory(targetSkillsDir) {
  const invJson = path.join(targetSkillsDir, 'inventory.json');
  if (!fs.existsSync(invJson)) {
    return { synced: false, reason: 'no_inventory_json' };
  }

  // Prefer sibling workflow_lint.mjs --sync if present under parent config dir
  const parentRoot = path.dirname(targetSkillsDir);
  const lintScript = path.join(parentRoot, 'scripts', 'workflow_lint.mjs');
  if (fs.existsSync(lintScript)) {
    const res = spawnSync(process.execPath, [lintScript, '--root', parentRoot, '--sync'], {
      encoding: 'utf8',
    });
    if (res.status === 0) {
      return { synced: true, method: 'workflow_lint_sync' };
    }
  }

  // Fallback: update inventory.json in-place for cec-prompts entry so cec lint never drifts
  try {
    const inv = JSON.parse(fs.readFileSync(invJson, 'utf8'));
    if (!Array.isArray(inv)) return { synced: false, reason: 'invalid_inventory_format' };
    const smPath = path.join(targetSkillsDir, 'cec-prompts', 'SKILL.md');
    const raw = fs.readFileSync(smPath, 'utf8');
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] || '';
    const dmi = /^disable-model-invocation:\s*true\s*$/m.test(fm);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    const desc = descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, '') : '';
    const record = {
      name: 'cec-prompts',
      directory: 'cec-prompts',
      origin: 'original',
      invocation_policy: dmi ? 'explicit_only_dmi' : 'automatic_when_relevant',
      description_chars: desc.length,
      description: desc,
      has_license: true,
    };
    const idx = inv.findIndex((i) => i.directory === 'cec-prompts' || i.name === 'cec-prompts');
    if (idx >= 0) inv[idx] = record;
    else {
      inv.push(record);
      inv.sort((a, b) => String(a.directory || a.name).localeCompare(String(b.directory || b.name)));
    }
    const tmp = `${invJson}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(inv, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, invJson);
    return { synced: true, method: 'in_place_inventory_json' };
  } catch (e) {
    return { synced: false, reason: e.message };
  }
}

export function installCompanionSkill({
  repoRoot,
  targetSkillsDir = defaultSkillsTarget(),
  mode = 'active',
  writePointer = true,
  syncInventory = true,
  dryRun = false,
  force = false,
  homeDir = os.homedir(),
} = {}) {
  if (!['active', 'dmi'].includes(mode)) {
    throw new Error(`Invalid --mode "${mode}". Expected "active" or "dmi".`);
  }
  const root = path.resolve(repoRoot);
  const srcSkillMd = path.join(root, 'skills', 'cec-prompts', 'SKILL.md');
  if (!fs.existsSync(srcSkillMd)) {
    throw new Error(`Source companion skill not found: ${srcSkillMd}`);
  }

  const targetRoot = path.resolve(targetSkillsDir);
  const destDir = path.join(targetRoot, 'cec-prompts');
  const destSkillMd = path.join(destDir, 'SKILL.md');
  const destLicense = path.join(destDir, 'LICENSE');
  const existed = fs.existsSync(destSkillMd);

  if (existed && !force && !dryRun) {
    // Still allow idempotent overwrite only when --force is passed
    return {
      status: 'SKIPPED',
      reason: 'Skill already exists (pass --force to update)',
      destination: destSkillMd,
      mode,
    };
  }

  let pkg = { name: 'cec-prompts', license: 'MIT', author: '', homepage: '' };
  try {
    const rawPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    pkg = {
      name: rawPkg.name || pkg.name,
      license: rawPkg.license || pkg.license,
      author: rawPkg.author || '',
      homepage: rawPkg.homepage || '',
    };
  } catch {
    // keep defaults
  }

  const raw = fs.readFileSync(srcSkillMd, 'utf8');
  const transformed = applySkillMode(raw, mode);
  const pointerPath = defaultPointerPath(homeDir);
  const pointerData = {
    promptsDir: root,
    installedSkill: destSkillMd,
    mode,
    author: pkg.author,
    license: pkg.license,
    source: pkg.homepage,
    updatedAt: new Date().toISOString(),
  };

  let inventorySync = { synced: false, reason: 'skipped' };

  if (!dryRun) {
    fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(destSkillMd, transformed, 'utf8');
    const rootLicense = path.join(root, 'LICENSE');
    if (fs.existsSync(rootLicense)) {
      fs.copyFileSync(rootLicense, destLicense);
    }
    const rootNotice = path.join(root, 'NOTICE');
    if (fs.existsSync(rootNotice)) {
      fs.copyFileSync(rootNotice, path.join(destDir, 'NOTICE'));
    }
    if (writePointer) {
      fs.mkdirSync(path.dirname(pointerPath), { recursive: true });
      fs.writeFileSync(pointerPath, JSON.stringify(pointerData, null, 2) + '\n', 'utf8');
    }
    if (syncInventory) {
      inventorySync = syncSiblingInventory(targetRoot);
    }
  }

  return {
    status: dryRun ? 'DRY_RUN' : 'INSTALLED',
    mode,
    destination: destSkillMd,
    pointer: writePointer ? pointerPath : null,
    inventory_sync: inventorySync,
  };
}
