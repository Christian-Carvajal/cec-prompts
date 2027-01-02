// Pure-English brain-dump digester (zero LLM tokens, deterministic, <5ms)

const HIDDEN_CONTROL_RE = /[\u202A-\u202E\u2066-\u2069\u200B\u200C\u200E\u200F\u{E0000}-\u{E007F}]/gu;

const CONSTRAINT_RE = /\b(?:never|don'?t|do not|must(?:\s+not)?|without|keep|preserve|avoid|only|before|limit|budget|max(?:imum)?|min(?:imum)?|no\s+(?:dark|em-dash|login|framework|external|tracking|signup|analytics|leak)|cannot|can't)\b/i;

const PLATFORM_PATTERNS = [
  { name: 'netlify', re: /\bnetlify\b/i },
  { name: 'vercel', re: /\bvercel\b/i },
  { name: 'cloudflare', re: /\bcloudflare\b/i },
  { name: 'github-pages', re: /\bgithub\s+pages\b/i },
  { name: 'react', re: /\breact\b/i },
  { name: 'nextjs', re: /\bnext\.?js\b/i },
  { name: 'vue', re: /\bvue\b/i },
  { name: 'svelte', re: /\bsvelte\b/i },
  { name: 'html-css-js', re: /\b(?:static\s+(?:site|html)|vanilla\s+js|plain\s+html|html\s+and\s+css)\b/i },
  { name: 'mobile', re: /\b(?:mobile|phone|phones|iphone|android|responsive|390px|narrow\s+screen)\b/i },
  { name: 'rust', re: /\brust\b|\bcargo\b/i },
  { name: 'python', re: /\bpython\b|\bpytest\b|\bfastapi\b/i },
  { name: 'node', re: /\bnode(?:\.js)?\b|\btypescript\b|\bjavascript\b/i },
  { name: 'roblox', re: /\broblox\b|\bluau\b/i },
  { name: 'sqlite', re: /\bsqlite\b/i },
  { name: 'postgres', re: /\bpostgres(?:ql)?\b|\bsupabase\b/i },
  { name: 'ollama', re: /\bollama\b|\bgguf\b|\blocal\s+llm\b/i },
];

const VAGUE_TERMS = [
  { term: 'clean', expansion: 'Define explicit type scale, spacing rhythm, and remove redundant containers or filler copy.' },
  { term: 'modern', expansion: 'Ground visual direction in the subject matter rather than generic card grids or stock gradients.' },
  { term: 'fast', expansion: 'Set concrete payload/latency budget, avoid unnecessary JS dependencies, and verify real load/render behavior.' },
  { term: 'smooth', expansion: 'Animate GPU-composited transform/opacity only, handle rapid interruption cleanly, and provide prefers-reduced-motion fallback.' },
  { term: 'nice', expansion: 'Translate into observable layout hierarchy, contrast (>= 4.5:1 text / 3:1 UI), and clear primary action.' },
  { term: 'awesome', expansion: 'Specify exact user task success criteria at 1440x900 desktop and 390x844 mobile viewports.' },
  { term: 'simple', expansion: 'Trim secondary controls and prove the primary journey completes in minimal steps without hidden state.' },
  { term: 'secure', expansion: 'Check concrete trust boundaries, response headers (CSP/HSTS), secret isolation, and unsafe DOM/SQL sinks.' },
  { term: 'better', expansion: 'Pin a measurable baseline defect and define the observable pass/fail check that proves improvement.' },
];

export function sanitizeUserText(raw) {
  const input = String(raw || '');
  let strippedCount = 0;
  const cleaned = input
    .replace(HIDDEN_CONTROL_RE, () => {
      strippedCount += 1;
      return '';
    })
    .replace(/<\/?user_brief\b[^>]*>/gi, '[escaped_user_brief_tag]');
  return {
    text: cleaned.replace(/\r\n/g, '\n').trim(),
    strippedHiddenChars: strippedCount,
  };
}

function splitClauses(text) {
  return text
    .split(/(?:[\n;]+|(?<=[.!?])\s+|\s*,\s*(?=(?:and\s+)?(?:also|oh\s+and|wait|make\s+sure|never|don'?t|do\s+not|add|let|keep|must|check|fix|audit|build|redesign|works|before)\b))/i)
    .map((c) => c.trim().replace(/^(?:ok\s+so|so|and\s+also|oh\s+and|wait\s+also|also|and)\s+/i, '').trim())
    .filter((c) => c.length >= 3);
}

export function digestBrainDump(rawText) {
  const { text, strippedHiddenChars } = sanitizeUserText(rawText);
  const clauses = splitClauses(text);

  const goal = clauses[0] || text;
  const hardConstraints = [];
  const features = [];

  for (let i = 0; i < clauses.length; i++) {
    const clause = clauses[i];
    if (CONSTRAINT_RE.test(clause)) {
      hardConstraints.push(clause);
    } else if (i > 0) {
      features.push(clause);
    }
  }

  const platforms = PLATFORM_PATTERNS
    .filter((p) => p.re.test(text))
    .map((p) => p.name);

  const vagueTerms = VAGUE_TERMS
    .filter((v) => new RegExp(`\\b${v.term}\\b`, 'i').test(text))
    .map((v) => ({ term: v.term, expansion: v.expansion }));

  const wordCount = text ? text.split(/\s+/).length : 0;

  return {
    raw: text,
    word_count: wordCount,
    stripped_hidden_chars: strippedHiddenChars,
    goal,
    features,
    hard_constraints: hardConstraints,
    platforms,
    vague_terms: vagueTerms,
    is_brain_dump: wordCount >= 22 || clauses.length >= 3,
  };
}

export function formatDigestedSummary(digested) {
  const lines = [];
  lines.push(`- Goal: ${digested.goal}`);
  if (digested.features.length > 0) {
    lines.push(`- Requested features: ${digested.features.join(' | ')}`);
  }
  if (digested.hard_constraints.length > 0) {
    lines.push(`- Hard constraints (non-negotiable): ${digested.hard_constraints.join(' | ')}`);
  }
  if (digested.platforms.length > 0) {
    lines.push(`- Detected stack/platform: ${digested.platforms.join(', ')}`);
  }
  if (digested.vague_terms.length > 0) {
    lines.push(`- Vague terms to expand before coding: ${digested.vague_terms.map((v) => v.term).join(', ')}`);
  }
  return lines.join('\n');
}
