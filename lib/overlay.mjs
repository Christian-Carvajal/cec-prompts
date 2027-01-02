import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function defaultUserLocalDir() {
  if (process.env.CEC_PROMPTS_LOCAL_DIR) {
    return path.resolve(process.env.CEC_PROMPTS_LOCAL_DIR);
  }
  return path.join(os.homedir(), '.cec', 'prompts');
}

export function repoLocalDir(repoRoot) {
  return path.join(path.resolve(repoRoot), 'local');
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function normalizeLayerEntries(rows, baseDir, layerName) {
  if (!Array.isArray(rows)) return [];
  const rootResolved = path.resolve(baseDir);
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string') continue;
    const relPath = typeof row.path === 'string' ? row.path : '';
    let resolvedPath = '';
    if (relPath) {
      const candidate = path.resolve(rootResolved, relPath);
      const rel = path.relative(rootResolved, candidate);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        continue; // block catalog path traversal escaping layer root
      }
      resolvedPath = candidate;
    }
    out.push({
      ...row,
      layer: layerName,
      layerRoot: rootResolved,
      resolvedPath,
    });
  }
  return out;
}

/**
 * Load merged catalog layers in priority order:
 *   1. Repo-local private overrides (<repo>/local/catalog.json)
 *   2. User-home private vault (~/.cec/prompts/catalog.json or CEC_PROMPTS_LOCAL_DIR)
 *   3. Public catalog (<repo>/catalog.json)
 *
 * Non-destructive merge: local layers can add new IDs or override public IDs
 * without mutating tracked public files.
 */
export function loadMergedCatalog(repoRoot, {
  includeLocal = true,
  userLocalDir = defaultUserLocalDir(),
  repoLocalOverrideDir = null,
} = {}) {
  const root = path.resolve(repoRoot);
  const publicCatalogPath = path.join(root, 'catalog.json');
  const publicRaw = readJsonIfExists(publicCatalogPath) || [];
  const publicEntries = normalizeLayerEntries(publicRaw, root, 'public');

  const byId = new Map();
  for (const entry of publicEntries) {
    byId.set(entry.id, entry);
  }

  const layersLoaded = [{ name: 'public', root, count: publicEntries.length }];

  if (includeLocal) {
    const homeDir = path.resolve(userLocalDir);
    const homeCatalogPath = path.join(homeDir, 'catalog.json');
    const homeRaw = readJsonIfExists(homeCatalogPath);
    if (Array.isArray(homeRaw)) {
      const homeEntries = normalizeLayerEntries(homeRaw, homeDir, 'local');
      for (const entry of homeEntries) {
        const existed = byId.has(entry.id);
        byId.set(entry.id, {
          ...entry,
          layer: existed ? 'override' : 'local',
          overridesPublic: existed,
        });
      }
      layersLoaded.push({ name: 'user_local', root: homeDir, count: homeEntries.length });
    }

    const rLocalDir = path.resolve(repoLocalOverrideDir || repoLocalDir(root));
    const rLocalCatalogPath = path.join(rLocalDir, 'catalog.json');
    const rLocalRaw = readJsonIfExists(rLocalCatalogPath);
    if (Array.isArray(rLocalRaw)) {
      const rLocalEntries = normalizeLayerEntries(rLocalRaw, rLocalDir, 'local');
      for (const entry of rLocalEntries) {
        const existed = byId.has(entry.id);
        byId.set(entry.id, {
          ...entry,
          layer: existed ? 'override' : 'local',
          overridesPublic: existed,
        });
      }
      layersLoaded.push({ name: 'repo_local', root: rLocalDir, count: rLocalEntries.length });
    }
  }

  return {
    entries: Array.from(byId.values()),
    byId,
    layers: layersLoaded,
  };
}
