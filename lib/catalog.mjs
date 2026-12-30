import { loadMergedCatalog } from './overlay.mjs';

export function categorySlugFromPath(relPath = '') {
  const m = String(relPath).match(/^prompts\/([^/]+)\//);
  return m ? m[1] : '';
}

function collectBridgeSkills(bridge) {
  if (!bridge || typeof bridge !== 'object') return [];
  const out = [];
  if (bridge.lead_skill) out.push(String(bridge.lead_skill).toLowerCase());
  if (Array.isArray(bridge.specialist_skills)) {
    for (const s of bridge.specialist_skills) out.push(String(s).toLowerCase());
  }
  if (Array.isArray(bridge.phases)) {
    for (const ph of bridge.phases) {
      if (ph?.lead_skill) out.push(String(ph.lead_skill).toLowerCase());
      if (Array.isArray(ph?.specialist_skills)) {
        for (const s of ph.specialist_skills) out.push(String(s).toLowerCase());
      }
    }
  }
  return out;
}

export function filterCatalog(entries, {
  category = '',
  mode = '',
  tag = '',
  skill = '',
  layer = '',
  origin = '',
} = {}) {
  const catQ = category.trim().toLowerCase();
  const modeQ = mode.trim().toLowerCase();
  const tagQ = tag.trim().toLowerCase();
  const skillQ = skill.trim().toLowerCase();
  const layerQ = layer.trim().toLowerCase();
  const originQ = origin.trim().toLowerCase();

  return entries.filter((row) => {
    if (catQ) {
      const slug = categorySlugFromPath(row.path).toLowerCase();
      const catName = String(row.category || '').toLowerCase();
      if (slug !== catQ && !catName.includes(catQ)) return false;
    }
    if (modeQ && String(row.mode || '').toLowerCase() !== modeQ) return false;
    if (layerQ && String(row.layer || '').toLowerCase() !== layerQ) return false;
    if (originQ && String(row.origin || '').toLowerCase() !== originQ) return false;
    if (tagQ) {
      const tags = Array.isArray(row.tags) ? row.tags.map((t) => String(t).toLowerCase()) : [];
      if (!tags.some((t) => t === tagQ || t.includes(tagQ))) return false;
    }
    if (skillQ) {
      const allSkills = collectBridgeSkills(row.bridge);
      if (!allSkills.some((s) => s === skillQ || s.includes(skillQ))) return false;
    }
    return true;
  });
}

export function searchCatalog(entries, query, { limit = 10 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return entries.slice(0, limit).map((row) => ({ score: 1, row }));

  const tokens = q.split(/[^a-z0-9-]+/).filter((t) => t.length >= 2);
  const scored = [];

  for (const row of entries) {
    let score = 0;
    const id = String(row.id || '').toLowerCase();
    const title = String(row.title || '').toLowerCase();
    const category = String(row.category || '').toLowerCase();
    const slug = categorySlugFromPath(row.path).toLowerCase();
    const tags = Array.isArray(row.tags) ? row.tags.join(' ').toLowerCase() : '';
    const triggers = Array.isArray(row.intent?.triggers) ? row.intent.triggers.join(' ').toLowerCase() : '';
    const skills = collectBridgeSkills(row.bridge).join(' ');
    const rest = `${row.inputs || ''} ${row.deliverable || ''} ${row.check || ''}`.toLowerCase();

    if (id === q) score += 20;
    else if (id.includes(q)) score += 10;
    if (title.includes(q)) score += 9;
    if (triggers.includes(q)) score += 8;
    if (tags.includes(q)) score += 6;
    if (category.includes(q) || slug.includes(q)) score += 5;
    if (skills.includes(q)) score += 5;
    if (rest.includes(q)) score += 3;

    for (const tok of tokens) {
      if (id.includes(tok)) score += 4;
      if (title.includes(tok)) score += 3;
      if (triggers.includes(tok)) score += 3;
      if (tags.includes(tok)) score += 2.5;
      if (category.includes(tok) || slug.includes(tok)) score += 2;
      if (skills.includes(tok)) score += 2;
      if (rest.includes(tok)) score += 1;
    }

    if (score > 0) {
      scored.push({ score: Number(score.toFixed(2)), row });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id));
  return scored.slice(0, limit);
}

export function getPromptEntry(repoRoot, id, opts = {}) {
  const merged = loadMergedCatalog(repoRoot, opts);
  return merged.byId.get(id) || null;
}
