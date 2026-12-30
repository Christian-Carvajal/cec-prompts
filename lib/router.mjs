import { sanitizeUserText } from './digest.mjs';
import { categorySlugFromPath } from './catalog.mjs';

const NEGATION_CUES = new Set([
  'not', "don't", 'dont', 'never', 'without', 'instead', 'skip', 'avoid',
  'no', "won't", 'wont', "can't", 'cant', 'stop', 'drop',
]);

const BASELINE_ADJECTIVES = new Set([
  'clean', 'modern', 'fast', 'nice', 'good', 'great', 'awesome', 'simple',
  'mobile', 'phone', 'phones', 'responsive', 'accessible', 'secure',
]);

const TIER1_QA_RE = /^(?:what|who|when|where|why|how\s+many|define|explain\s+briefly|is\s+there|can\s+you\s+tell\s+me)\b/i;
const TIER1_TRIVIAL_EDIT_RE = /^(?:rename|fix\s+(?:the\s+)?typo|change\s+(?:the\s+)?(?:word|text|label|color|port)|delete\s+(?:this\s+)?line|add\s+a\s+comment|format\s+this\s+file|bump\s+version)\b/i;

const LIFECYCLE_RANK = {
  // Phase 1: Discovery, planning, scoping, research
  discovery: 10,
  scope: 12,
  proposal: 14,
  'deep-research': 15,
  literature: 16,
  conflict: 17,
  paper: 18,
  compare: 19,
  'design-research': 20,
  'brand-tokens': 22,
  onboarding: 24,
  dataset: 25,
  // Phase 2: Architecture, system, primary implementation
  'design-system': 28,
  migration: 29,
  'blank-slate-ui': 30,
  'portfolio-lab': 30,
  redesign: 31,
  dashboard: 32,
  'vertical-slice': 33,
  refactor: 34,
  debug: 35,
  performance: 36,
  identity: 37,
  game: 38,
  storyboard: 38,
  slides: 38,
  spreadsheet: 38,
  chart: 38,
  experiment: 38,
  model: 38,
  reproduce: 38,
  automation: 38,
  prompt: 38,
  voice: 38,
  brief: 38,
  docs: 38,
  career: 38,
  teach: 38,
  study: 38,
  defense: 38,
  interview: 38,
  // Phase 3: Interaction, motion, accessibility refinement
  motion: 45,
  accessibility: 48,
  // Phase 4: Review, QA, tests, security, launch, handoff
  'visual-review': 55,
  'responsive-qa': 58,
  'code-review': 60,
  'test-plan': 62,
  evaluation: 64,
  security: 68,
  'launch-audit': 72,
  release: 76,
  retro: 80,
  handoff: 84,
  resume: 15,
};

const MIN_MATCH_SCORE = 6.0;
const MIN_SECONDARY_CHAIN_SCORE = 5.5;

function escapeRe(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitIntoClauses(text) {
  return text
    .toLowerCase()
    .split(/[.;!?\n]+|,\s*(?=(?:but|however|just|only|instead|never|don't|do\s+not|add|check|verify|audit|run|test|write|works|and\s+(?:then|also|make\s+sure|check|add|verify|audit|run|test|write))\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

function tokenizeWords(str) {
  return str.match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g) || [];
}

/**
 * Checks whether a phrase occurs in text, whether it hits the opening Goal clause (clauses[0]),
 * and whether every occurrence is negated (preceded within 4 tokens in the same clause by a negation cue).
 * Supports 0-2 intervening modifier words for phrases starting with "build a ", "make a ", "create a ", "new ".
 */
function findPhraseStatus(clauses, phrase) {
  const p = String(phrase || '').trim().toLowerCase();
  if (!p) return { present: false, positive: false, negated: false, inGoalClause: false };

  let pattern = escapeRe(p);
  if (/^(?:build|make|create|design)\s+(?:a\s+|me\s+a\s+)?[a-z0-9-]+/.test(p)) {
    const parts = p.split(/\s+/);
    const last = parts.pop();
    pattern = `${parts.map(escapeRe).join('\\s+')}\\s+(?:[a-z0-9-]+(?:,\\s*|\\s+)){0,3}${escapeRe(last)}`;
  }
  const pRe = new RegExp(`(?<![a-z0-9-])${pattern}(?![a-z0-9-])`, 'i');

  let anyPositive = false;
  let anyNegated = false;
  let inGoalClause = false;

  for (let ci = 0; ci < clauses.length; ci++) {
    const clause = clauses[ci];
    const match = pRe.exec(clause);
    if (!match) continue;
    const before = clause.slice(0, match.index);
    const beforeWords = tokenizeWords(before);
    const window = beforeWords.slice(-4);
    const isNegated = window.some((w) => NEGATION_CUES.has(w)) ||
      /\b(?:do\s+not|instead\s+of|rather\s+than|no\s+need\s+to)\s*$/i.test(before.trim());
    if (isNegated) anyNegated = true;
    else {
      anyPositive = true;
      if (ci === 0) inGoalClause = true;
    }
  }

  return {
    present: anyPositive || anyNegated,
    positive: anyPositive,
    negated: anyNegated && !anyPositive,
    inGoalClause,
  };
}

export function isTier1Trivial(rawText) {
  const clean = sanitizeUserText(rawText).text;
  if (!clean) return { trivial: true, reason: 'empty_input' };
  const words = tokenizeWords(clean);
  if (words.length <= 2) return { trivial: true, reason: 'too_short' };
  if (TIER1_TRIVIAL_EDIT_RE.test(clean) && words.length <= 12) {
    return { trivial: true, reason: 'tier1_trivial_edit' };
  }
  const hasActionIntent = /\b(?:build|design|redesign|audit|debug|fix|plan|scope|review|critique|migrate|refactor|test|evaluate|research|teach|interview|defense|prototype|extract|storyboard|benchmark|security|launch|handoff|resume)\b/i.test(clean);
  if (TIER1_QA_RE.test(clean) && words.length <= 11 && !hasActionIntent) {
    return { trivial: true, reason: 'tier1_quick_qa' };
  }
  return { trivial: false, reason: '' };
}

function scoreEntry(row, clauses, fullLower, wordsSet) {
  let score = 0;
  let explicitIdHit = false;
  const matchedSignals = [];
  const negatedSignals = [];

  const idStatus = findPhraseStatus(clauses, row.id);
  if (idStatus.positive) {
    score += 13;
    explicitIdHit = true;
    matchedSignals.push(`id:${row.id}`);
  } else if (idStatus.negated) {
    score -= 8;
    negatedSignals.push(`!id:${row.id}`);
  }

  const triggers = Array.isArray(row.intent?.triggers) ? row.intent.triggers : [];
  let goalClauseBonusApplied = false;
  for (const trig of triggers) {
    const st = findPhraseStatus(clauses, trig);
    if (!st.present) continue;
    const multiWord = trig.trim().includes(' ');
    const weight = multiWord ? 7.5 : 4.2;
    if (st.positive) {
      score += weight;
      if (st.inGoalClause && !goalClauseBonusApplied) {
        score += 4.5;
        goalClauseBonusApplied = true;
      }
      matchedSignals.push(trig);
    } else if (st.negated) {
      score -= multiWord ? 6.5 : 4.5;
      negatedSignals.push(`!${trig}`);
    }
  }

  const avoids = Array.isArray(row.intent?.avoid) ? row.intent.avoid : [];
  for (const av of avoids) {
    const st = findPhraseStatus(clauses, av);
    if (st.positive) {
      score -= 4.5;
      negatedSignals.push(`avoid:${av}`);
    }
  }

  const tags = Array.isArray(row.tags) ? row.tags : [];
  let tagBonus = 0;
  for (const tag of tags) {
    const st = findPhraseStatus(clauses, tag);
    if (st.positive && tagBonus < 6) {
      const w = tag.includes('-') || tag.includes(' ') ? 2.5 : 1.6;
      tagBonus += w;
      matchedSignals.push(`tag:${tag}`);
    }
  }
  score += tagBonus;

  const titleWords = tokenizeWords(String(row.title || '').toLowerCase())
    .filter((w) => w.length >= 4 && !BASELINE_ADJECTIVES.has(w));
  let titleHits = 0;
  for (const tw of titleWords) {
    if (wordsSet.has(tw) && titleHits < 3) {
      titleHits += 1;
      score += 1.2;
    }
  }

  // Secondary chain trigger hits (distinct secondary deliverables/actions only)
  const chainTriggers = Array.isArray(row.intent?.chain_triggers) ? row.intent.chain_triggers : [];
  const chainHits = [];
  for (const ct of chainTriggers) {
    const st = findPhraseStatus(clauses, ct);
    if (st.positive) chainHits.push(ct);
  }

  return {
    row,
    score: Number(score.toFixed(2)),
    explicitIdHit,
    matchedSignals: [...new Set(matchedSignals)],
    negatedSignals: [...new Set(negatedSignals)],
    chainHits: [...new Set(chainHits)],
  };
}

export function routePrompt(entries, rawText, { limit = 3, category = '' } = {}) {
  const { text, strippedHiddenChars } = sanitizeUserText(rawText);
  const tier1 = isTier1Trivial(text);
  if (tier1.trivial) {
    return {
      query: text,
      stripped_hidden_chars: strippedHiddenChars,
      matched: null,
      confidence: 0,
      ambiguous: false,
      skipped_reason: tier1.reason,
      reason: `Skipped prompt routing (${tier1.reason}); handle directly without prompt overhead.`,
      candidates: [],
      next_question: null,
    };
  }

  const pool = category
    ? entries.filter((r) => {
        const slug = categorySlugFromPath(r.path).toLowerCase();
        return slug === category.toLowerCase() || String(r.category || '').toLowerCase().includes(category.toLowerCase());
      })
    : entries;

  const clauses = splitIntoClauses(text);
  const fullLower = text.toLowerCase();
  const wordsSet = new Set(tokenizeWords(fullLower));

  const scored = pool
    .map((row) => scoreEntry(row, clauses, fullLower, wordsSet))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id));

  const top = scored[0];
  const second = scored[1];

  if (!top || top.score < MIN_MATCH_SCORE) {
    return {
      query: text,
      stripped_hidden_chars: strippedHiddenChars,
      matched: null,
      confidence: top ? Number(Math.min(0.49, top.score / 12).toFixed(2)) : 0,
      ambiguous: false,
      skipped_reason: 'low_confidence',
      reason: 'No prompt cleared the confidence threshold; proceed directly with task-skill-router.',
      candidates: scored.slice(0, limit).map((s) => ({
        id: s.row.id,
        title: s.row.title,
        category: s.row.category,
        score: s.score,
        signals: s.matchedSignals,
      })),
      next_question: null,
    };
  }

  const confidence = Number(Math.min(0.99, Math.max(0.55, top.score / (top.score + 5))).toFixed(2));
  const ambiguous = Boolean(
    second &&
    !top.explicitIdHit &&
    second.score >= MIN_MATCH_SCORE &&
    second.score / top.score >= 0.88 &&
    top.row.category === second.row.category
  );

  const nextQuestion = ambiguous
    ? `Two prompts fit closely: "${top.row.id}" (${top.row.title}) vs "${second.row.id}" (${second.row.title}). Which deliverable do you want first?`
    : null;

  return {
    query: text,
    stripped_hidden_chars: strippedHiddenChars,
    matched: top.row.id,
    matched_entry: top.row,
    confidence,
    ambiguous,
    skipped_reason: null,
    reason: `Matched "${top.row.id}" via [${top.matchedSignals.slice(0, 5).join(', ')}]`,
    candidates: scored.slice(0, limit).map((s) => ({
      id: s.row.id,
      title: s.row.title,
      category: s.row.category,
      score: s.score,
      signals: s.matchedSignals,
      chain_hits: s.chainHits,
    })),
    scored_all: scored,
    next_question: nextQuestion,
  };
}

/**
 * Progressive multi-stage chain planner with anti-overchaining guard:
 * - Stage 1 gets the full compiled prompt body.
 * - Stages 2..N only attach when the user names a distinct secondary action/deliverable
 *   (matching explicit chain_triggers and clearing the secondary score floor), never from
 *   baseline quality adjectives like "mobile", "clean", "fast", or "accessible".
 */
export function planPromptChain(entries, rawText, {
  maxStages = 4,
  forceSingle = false,
  forceId = '',
  category = '',
} = {}) {
  const routed = forceId
    ? (() => {
        const found = entries.find((e) => e.id === forceId);
        if (!found) throw new Error(`Unknown prompt ID: ${forceId}`);
        return {
          query: sanitizeUserText(rawText).text,
          stripped_hidden_chars: sanitizeUserText(rawText).strippedHiddenChars,
          matched: found.id,
          matched_entry: found,
          confidence: 1,
          ambiguous: false,
          skipped_reason: null,
          reason: `Forced prompt ID "${found.id}"`,
          candidates: [{ id: found.id, title: found.title, category: found.category, score: 100, signals: ['forced'] }],
          scored_all: [],
          next_question: null,
        };
      })()
    : routePrompt(entries, rawText, { limit: 6, category });

  if (!routed.matched || !routed.matched_entry) {
    return {
      ...routed,
      mode: 'skip',
      stages: [],
    };
  }

  const primary = routed.matched_entry;
  if (forceSingle || maxStages <= 1) {
    return {
      ...routed,
      mode: 'single',
      stages: [{
        stage: 1,
        role: 'primary',
        id: primary.id,
        entry: primary,
        lifecycle_rank: LIFECYCLE_RANK[primary.id] ?? 50,
        signals: routed.candidates[0]?.signals || [],
      }],
    };
  }

  const primaryRank = LIFECYCLE_RANK[primary.id] ?? 50;
  const secondaryPicked = [];
  const usedIds = new Set([primary.id]);
  const usedGroups = new Set([primary.intent?.stage_group || primary.id]);

  // Avoid pairing overlapping build leads (e.g., blank-slate-ui + redesign + portfolio-lab)
  const buildLeadIds = new Set(['blank-slate-ui', 'redesign', 'portfolio-lab', 'vertical-slice']);
  const primaryIsBuild = buildLeadIds.has(primary.id);

  for (const cand of (routed.scored_all || [])) {
    if (secondaryPicked.length >= maxStages - 1) break;
    const id = cand.row.id;
    if (usedIds.has(id)) continue;
    if (primaryIsBuild && buildLeadIds.has(id)) continue;

    const group = cand.row.intent?.stage_group || id;
    if (usedGroups.has(group)) continue;

    // Anti-overchaining guard: require explicit distinct secondary chain_triggers hit + score floor
    if (cand.chainHits.length === 0) continue;
    if (cand.score < MIN_SECONDARY_CHAIN_SCORE) continue;

    usedIds.add(id);
    usedGroups.add(group);
    secondaryPicked.push({
      role: 'secondary',
      id,
      entry: cand.row,
      lifecycle_rank: LIFECYCLE_RANK[id] ?? 50,
      signals: cand.chainHits,
      score: cand.score,
    });
  }

  if (secondaryPicked.length === 0) {
    return {
      ...routed,
      mode: 'single',
      stages: [{
        stage: 1,
        role: 'primary',
        id: primary.id,
        entry: primary,
        lifecycle_rank: primaryRank,
        signals: routed.candidates[0]?.signals || [],
      }],
    };
  }

  const combined = [
    {
      role: 'primary',
      id: primary.id,
      entry: primary,
      lifecycle_rank: primaryRank,
      signals: routed.candidates[0]?.signals || [],
      score: routed.candidates[0]?.score || 10,
    },
    ...secondaryPicked,
  ];

  // Order by natural engineering lifecycle (e.g., scope -> blank-slate-ui -> motion -> launch-audit)
  combined.sort((a, b) => a.lifecycle_rank - b.lifecycle_rank || (a.role === 'primary' ? -1 : 1));

  const stages = combined.map((s, idx) => ({
    stage: idx + 1,
    role: idx === 0 ? 'primary' : 'secondary',
    id: s.id,
    entry: s.entry,
    lifecycle_rank: s.lifecycle_rank,
    signals: s.signals,
  }));

  return {
    ...routed,
    matched: stages[0].id,
    matched_entry: stages[0].entry,
    reason: `Chained ${stages.length} stages in lifecycle order: ${stages.map((s) => s.id).join(' -> ')}`,
    mode: 'chain',
    stages,
  };
}
