import fs from 'node:fs';
import path from 'node:path';

const FENCE = '```';

/**
 * Extract the single ```text ... ``` copyable prompt block from a prompt Markdown file.
 * Never returns the example brief, "What a useful answer looks like", or source citations.
 */
export function extractPromptBody(markdownText, label = '<prompt>') {
  const normalized = String(markdownText || '').replace(/\r\n/g, '\n');
  const fenceCount = (normalized.match(/^```/gm) || []).length;
  const matches = [...normalized.matchAll(/^```text\n([\s\S]+?)\n```$/gm)];
  if (matches.length !== 1 || fenceCount !== 2) {
    throw new Error(`Expected exactly one \`\`\`text block in ${label} (found ${matches.length} blocks, ${fenceCount} fences)`);
  }
  return matches[0][1].trim();
}

export function readPromptBodyFromEntry(entry) {
  if (!entry || !entry.resolvedPath) {
    throw new Error('Invalid catalog entry: missing resolvedPath');
  }
  const filePath = path.resolve(entry.resolvedPath);
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new Error(`Prompt file not found: ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  return {
    raw,
    body: extractPromptBody(raw, entry.path || filePath),
  };
}

export function listSlotsInBody(body) {
  const re = /\[([a-z][a-z0-9_-]*):\s*([^\]]+)\]/g;
  const seen = new Map();
  let m;
  while ((m = re.exec(body)) !== null) {
    const key = m[1];
    const hint = m[2].trim();
    if (!seen.has(key)) {
      const optional = /\boptional\b/i.test(hint);
      seen.set(key, { key, hint, optional });
    }
  }
  return Array.from(seen.values());
}

export { FENCE };
