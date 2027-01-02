import fs from 'node:fs';
import path from 'node:path';
import { defaultUserLocalDir } from './overlay.mjs';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function scaffoldPrompt({
  repoRoot,
  targetSpec,
  title = '',
  mode = 'task',
  local = true,
  userLocalDir = defaultUserLocalDir(),
  dryRun = false,
} = {}) {
  const parts = String(targetSpec || '').split('/').filter(Boolean);
  if (parts.length !== 2) {
    throw new Error('Usage: cec-prompts new <category-slug>/<prompt-id> --title "<Title>" [--local]');
  }
  const [catSlug, id] = parts;
  if (!SLUG_RE.test(catSlug) || !SLUG_RE.test(id)) {
    throw new Error(`Category and ID must be lowercase slugs (got "${catSlug}/${id}")`);
  }
  if (!['task', 'interactive', 'multi-stage'].includes(mode)) {
    throw new Error(`Invalid mode "${mode}". Use task, interactive, or multi-stage.`);
  }

  const finalTitle = title.trim() || id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  const baseDir = local ? path.resolve(userLocalDir) : path.resolve(repoRoot);
  const relPath = `prompts/${catSlug}/${id}.md`;
  const fullPath = path.join(baseDir, relPath);

  if (fs.existsSync(fullPath)) {
    throw new Error(`Prompt file already exists: ${fullPath}`);
  }

  const pauseLine = mode === 'interactive'
    ? 'Ask one focused diagnostic question first and wait for my reply before revealing the answer.\n\n'
    : '';

  const checkSentence = 'Verify the primary deliverable against one concrete failing edge case before declaring completion.';
  const deliverableSentence = 'A complete, verifiable output with concrete next steps and explicit remaining risks.';

  const mdContent = `${local ? '' : `[All categories](../../README.md) · [${catSlug}](README.md)\n\n`}# ${finalTitle}

**Bring** goal, context, constraints, and existing artifacts.

**Example brief**

> Replace this fictional brief with a realistic scenario showing the input and constraint you care about.

## Copy this prompt

Replace the bracketed slots with your material.

\`\`\`text
${pauseLine}${finalTitle}.

My brief: [brief: Goal, context, constraints, and existing artifacts]
Limits and access: [constraints: Optional tool, time, or scope restrictions]

1. Pin the baseline and boundaries

Start by separating verified facts from assumptions. List what must remain unchanged, what evidence is supplied, and what stays out of scope. If required material is missing, state the gap explicitly instead of inventing details.

2. Execute the core task

Produce the simplest solution that satisfies the real constraints without unnecessary abstraction. Keep every decision traceable to the supplied material so another reviewer can follow the reasoning quickly.

3. Run the falsifiable check

${checkSentence} Record the exact inputs tested, the observed outcome, and any case that could not be verified locally.

4. Deliverable

${deliverableSentence}
\`\`\`

## What a useful answer looks like

> Show one concrete observation that distinguishes a genuinely working result from a superficially plausible one.

## Why this check matters

${local ? 'Private local prompt check tailored to your workspace workflow.' : 'Replace this note with a verified public citation: [Source Label](https://example.org/source)'}
`;

  const catalogPath = path.join(baseDir, 'catalog.json');
  const existingCatalog = fs.existsSync(catalogPath)
    ? JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
    : [];

  if (existingCatalog.some((r) => r.id === id)) {
    throw new Error(`Prompt ID "${id}" already exists in ${catalogPath}`);
  }

  const newEntry = {
    id,
    title: finalTitle,
    category: catSlug,
    path: relPath,
    inputs: 'Goal, context, constraints, and existing artifacts',
    slots: ['brief', 'constraints'],
    mode,
    origin: local ? 'local' : 'original',
    tags: [catSlug, id],
    intent: {
      triggers: [id.replace(/-/g, ' '), finalTitle.toLowerCase()],
      avoid: [],
      chain_triggers: [],
      stage_group: catSlug,
    },
    deliverable: deliverableSentence,
    check: checkSentence,
    ...(local ? {} : { source: { label: 'Source Label', url: 'https://example.org/source' } }),
    bridge: {
      tier: 2,
      lead_skill: 'ponytail',
      specialist_skills: [],
      mcps: [],
      clis: ['rg', 'node'],
      verify_commands: [],
    },
  };

  if (!dryRun) {
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, mdContent, 'utf8');
    existingCatalog.push(newEntry);
    fs.writeFileSync(catalogPath, JSON.stringify(existingCatalog, null, 2) + '\n', 'utf8');
  }

  return {
    status: dryRun ? 'DRY_RUN' : 'CREATED',
    layer: local ? 'local' : 'public',
    id,
    file: fullPath,
    catalog: catalogPath,
  };
}
