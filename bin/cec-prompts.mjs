#!/usr/bin/env node
/**
 * cec-prompts: Zero-dependency local-first prompt compiler, pure-English brain-dump
 * digester, live local capability planner, and 55-prompt library.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMergedCatalog } from '../lib/overlay.mjs';
import { filterCatalog, searchCatalog, getPromptEntry } from '../lib/catalog.mjs';
import { readPromptBodyFromEntry, listSlotsInBody } from '../lib/extract.mjs';
import { digestBrainDump, formatDigestedSummary } from '../lib/digest.mjs';
import { fillPromptSlots, buildSlotValuesFromDigest } from '../lib/fill.mjs';
import { routePrompt, planPromptChain } from '../lib/router.mjs';
import { scanLocalEnvironment } from '../lib/env-scan.mjs';
import { buildExecutionPlan, renderBridgeEnvelope } from '../lib/bridge.mjs';
import { copyToClipboard } from '../lib/clipboard.mjs';
import { validateLibrary } from '../lib/validate.mjs';
import { scanPromptRepo } from '../lib/scanner.mjs';
import { scaffoldPrompt } from '../lib/scaffold.mjs';
import { installCompanionSkill } from '../lib/install-skill.mjs';
import { runDoctor, runRoutingEval } from '../lib/doctor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function getPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    return pkg.version || '1.1.0';
  } catch {
    return '1.1.0';
  }
}

function printHelp() {
  console.log(`cec-prompts v${getPackageVersion()} (zero-dependency local-first prompt compiler & tool planner)

Usage:
  cec-prompts <command> [options]

Commands:
  enhance [text] [--stdin] [--input-file <f>] [--id <id>] [--single] [--max-stages 4]
          [--fill key=val] [--bridge] [--skills-root <dir>] [--copy] [--json]
      Digest pure English, auto-route (single or progressive chain), compile brief, and optionally attach live Tool & Skill Execution Plan
  chain [text] [--stdin] [--input-file <f>] [--max-stages 4] [--bridge] [--copy] [--json]
      Explicit multi-stage alias for enhance
  route [text] [--stdin] [--input-file <f>] [--limit 3] [--category <c>] [--json]
      Deterministically match pure English to prompt IDs (0 LLM tokens, negation-aware)
  digest [text] [--stdin] [--input-file <f>] [--json]
      Extract goal, features, hard constraints, platform hints, and vague terms
  env [--skills-root <dir>] [--mcp-config <file>] [--json]
      Scan installed local skills, MCP server names (zero secrets), and local CLIs
  list [--category <c>] [--mode <m>] [--tag <t>] [--skill <s>] [--layer public|local|override] [--json]
      List prompts across public and local overlay layers
  search <query> [--limit 10] [--json]
      Weighted offline search across catalog metadata
  show <id> [--raw] [--fill key=val] [--vars <file.json>] [--bridge] [--copy] [--strict-slots] [--json]
      Print a single prompt body (optionally filled, bridged, or copied to clipboard)
  bridge <id> [--fill key=val] [--vars <file.json>] [--skills-root <dir>] [--copy] [--json]
      Shorthand for show <id> --bridge
  new <category>/<id> --title "<Title>" [--mode task|interactive|multi-stage] [--local] [--dry-run]
      Scaffold a schema-compliant prompt in private ~/.cec/prompts/ (--local) or public prompts/
  install-skill [--target <skills-dir>] [--mode active|dmi] [--no-pointer] [--no-sync] [--dry-run] [--force]
      Install skills/cec-prompts/SKILL.md and write ~/.cec/prompts.config.json pointer
  validate [--include-local] [--json]
      Validate public catalog (strict) and optional local overlays (pragmatic)
  scan [--include-local] [--max-score 15] [--json]
      Static Trojan Source, Unicode smuggling, and prompt-injection security scan
  eval [--json]
      Run frozen pure-English routing & brain-dump benchmark (tests/routing-cases.json)
  doctor [--include-local] [--skills-root <dir>] [--json]
      All-in-one health check (validate + scan + eval + env)`);
}

function getFlagValue(args, name) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1] !== undefined && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return '';
}

function getRepeatableFlag(args, name) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name && args[i + 1] !== undefined) {
      out.push(args[++i]);
    }
  }
  return out;
}

const VALUE_FLAGS = new Set([
  '--category', '--mode', '--tag', '--skill', '--layer', '--origin', '--limit',
  '--id', '--max-stages', '--fill', '--vars', '--skills-root', '--mcp-config',
  '--input-file', '--title', '--target', '--max-score', '--local-dir',
]);

function getPositionalArgs(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      if (VALUE_FLAGS.has(a)) i += 1;
      continue;
    }
    out.push(a);
  }
  return out;
}

function parseFillArgs(args) {
  const values = {};
  const varsFile = getFlagValue(args, '--vars');
  if (varsFile) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(varsFile), 'utf8'));
    Object.assign(values, parsed);
  }
  for (const pair of getRepeatableFlag(args, '--fill')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) throw new Error(`Invalid --fill "${pair}". Expected key=value`);
    const k = pair.slice(0, eq).trim();
    const v = pair.slice(eq + 1);
    values[k] = v;
  }
  return values;
}

function readInputText(args) {
  const inputFile = getFlagValue(args, '--input-file');
  if (inputFile) {
    return fs.readFileSync(path.resolve(inputFile), 'utf8');
  }
  if (args.includes('--stdin') || (!process.stdin.isTTY && getPositionalArgs(args).length === 0)) {
    return fs.readFileSync(0, 'utf8');
  }
  return getPositionalArgs(args).join(' ');
}

function resolveCatalogOpts(args) {
  const localDir = getFlagValue(args, '--local-dir');
  return {
    includeLocal: !args.includes('--public-only'),
    ...(localDir ? { userLocalDir: path.resolve(localDir) } : {}),
  };
}

function handleShowOrBridge(id, rest, forceBridge) {
  const asJson = rest.includes('--json');
  const withBridge = forceBridge || rest.includes('--bridge');
  const doCopy = rest.includes('--copy');
  const strict = rest.includes('--strict-slots');
  const skillsRoot = getFlagValue(rest, '--skills-root');
  const mcpConfigPath = getFlagValue(rest, '--mcp-config');

  const entry = getPromptEntry(REPO_ROOT, id, resolveCatalogOpts(rest));
  if (!entry) {
    console.error(`Unknown prompt ID "${id}". Run "cec-prompts list" to browse IDs.`);
    return 2;
  }

  const { body } = readPromptBodyFromEntry(entry);
  const fillValues = parseFillArgs(rest);
  const hasFills = Object.keys(fillValues).length > 0;
  const filled = fillPromptSlots(body, fillValues, {
    fencePrimary: hasFills,
    stripEmptyOptional: hasFills,
    strict,
  });

  if (filled.stripped_hidden_chars > 0) {
    console.error(`[WARN] Stripped ${filled.stripped_hidden_chars} hidden control character(s) from input.`);
  }
  if (hasFills && filled.missing_required.length > 0 && !asJson) {
    console.error(`[INFO] Unfilled required slot(s): ${filled.missing_required.join(', ')}`);
  }

  let outputText = filled.text;
  let executionPlan = null;

  if (withBridge) {
    const env = scanLocalEnvironment({ repoRoot: REPO_ROOT, skillsRoot, mcpConfigPath });
    executionPlan = buildExecutionPlan([{ stage: 1, role: 'primary', id: entry.id, entry, signals: ['direct'] }], env);
    outputText = `${filled.text}\n\n${renderBridgeEnvelope(executionPlan)}`;
  }

  let clipboard = null;
  if (doCopy) {
    clipboard = copyToClipboard(outputText);
  }

  if (asJson) {
    console.log(JSON.stringify({
      id: entry.id,
      title: entry.title,
      category: entry.category,
      layer: entry.layer,
      mode: entry.mode,
      filled: filled.filled,
      missing_required: filled.missing_required,
      ...(executionPlan ? { execution_plan: executionPlan } : {}),
      ...(clipboard ? { clipboard } : {}),
      prompt: outputText,
    }, null, 2));
  } else {
    console.log(outputText);
    if (clipboard) {
      console.error(`[COPIED] ${clipboard.bytes} bytes via ${clipboard.method}`);
    }
  }
  return 0;
}

function handleEnhance(rest, { forceMultiAlias = false } = {}) {
  const asJson = rest.includes('--json');
  const withBridge = rest.includes('--bridge');
  const doCopy = rest.includes('--copy');
  const forceSingle = !forceMultiAlias && rest.includes('--single');
  const forceId = getFlagValue(rest, '--id');
  const category = getFlagValue(rest, '--category');
  const maxStagesRaw = getFlagValue(rest, '--max-stages');
  const maxStages = maxStagesRaw ? Number(maxStagesRaw) : 4;
  const skillsRoot = getFlagValue(rest, '--skills-root');
  const mcpConfigPath = getFlagValue(rest, '--mcp-config');

  const rawText = readInputText(rest);
  if (!rawText.trim()) {
    console.error('Provide pure-English text, --stdin, or --input-file <path>.');
    return 1;
  }

  const digested = digestBrainDump(rawText);
  if (digested.stripped_hidden_chars > 0) {
    console.error(`[WARN] Stripped ${digested.stripped_hidden_chars} hidden control character(s) from input.`);
  }

  const { entries } = loadMergedCatalog(REPO_ROOT, resolveCatalogOpts(rest));
  const chain = planPromptChain(entries, digested.raw, {
    maxStages,
    forceSingle,
    forceId,
    category,
  });

  if (!chain.matched || chain.stages.length === 0) {
    if (asJson) {
      console.log(JSON.stringify({
        status: 'SKIP',
        matched: null,
        skipped_reason: chain.skipped_reason,
        reason: chain.reason,
        digest: digested,
        candidates: chain.candidates,
      }, null, 2));
    } else {
      console.log(chain.reason);
    }
    return 0;
  }

  const stage1 = chain.stages[0];
  const { body } = readPromptBodyFromEntry(stage1.entry);
  const slots = listSlotsInBody(body);
  const explicitFills = parseFillArgs(rest);
  const slotValues = buildSlotValuesFromDigest(slots, digested, explicitFills);
  const filled = fillPromptSlots(body, slotValues, {
    fencePrimary: true,
    stripEmptyOptional: true,
  });

  const sections = [];
  if (digested.is_brain_dump || digested.hard_constraints.length > 0 || digested.vague_terms.length > 0) {
    sections.push(`## Digested User Intent\n${formatDigestedSummary(digested)}`);
  }
  sections.push(filled.text);

  let executionPlan = null;
  if (withBridge) {
    const env = scanLocalEnvironment({ repoRoot: REPO_ROOT, skillsRoot, mcpConfigPath });
    executionPlan = buildExecutionPlan(chain.stages, env, digested);
    sections.push(renderBridgeEnvelope(executionPlan));
  } else {
    // Standalone Mode (Option C): append compact Pre-Execution Spec Lock + secondary stage cards
    const specLines = [
      '---',
      '## Pre-Execution Spec Lock',
      `1. Expand vague wishes into concrete testable criteria${digested.vague_terms.length ? ` (${digested.vague_terms.map((v) => v.term).join(', ')})` : ''}.`,
      '2. Show a concise 5-line Digested Brief (Goal, Expanded Specs, Hard Constraints, Active Prompt, Falsifiable Check) and start immediately.',
      '3. Ask at most 2 sharp questions with recommended defaults ONLY if a real blocker or contradiction exists.',
    ];
    if (chain.stages.length > 1) {
      specLines.push('', '## Chained Follow-On Checks');
      for (const st of chain.stages.slice(1)) {
        specLines.push(`- Stage ${st.stage} (${st.id} - ${st.entry.title}): ${st.entry.check}`);
      }
    }
    sections.push(specLines.join('\n'));
  }

  const compiled = sections.join('\n\n').trim();
  let clipboard = null;
  if (doCopy) {
    clipboard = copyToClipboard(compiled);
  }

  if (asJson) {
    console.log(JSON.stringify({
      status: 'MATCHED',
      mode: chain.mode,
      matched: chain.matched,
      confidence: chain.confidence,
      ambiguous: chain.ambiguous,
      next_question: chain.next_question,
      reason: chain.reason,
      digest: digested,
      stages: chain.stages.map((s) => ({
        stage: s.stage,
        role: s.role,
        id: s.id,
        title: s.entry.title,
        category: s.entry.category,
        check: s.entry.check,
        signals: s.signals,
      })),
      ...(executionPlan ? { execution_plan: executionPlan } : {}),
      ...(clipboard ? { clipboard } : {}),
      prompt: compiled,
    }, null, 2));
  } else {
    console.log(compiled);
    if (clipboard) {
      console.error(`[COPIED] ${clipboard.bytes} bytes via ${clipboard.method}`);
    }
  }
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const rest = argv.slice(1);

  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return 0;
  }

  if (cmd === 'list') {
    const { entries, layers } = loadMergedCatalog(REPO_ROOT, resolveCatalogOpts(rest));
    const filtered = filterCatalog(entries, {
      category: getFlagValue(rest, '--category'),
      mode: getFlagValue(rest, '--mode'),
      tag: getFlagValue(rest, '--tag'),
      skill: getFlagValue(rest, '--skill'),
      layer: getFlagValue(rest, '--layer'),
      origin: getFlagValue(rest, '--origin'),
    });
    if (rest.includes('--json')) {
      console.log(JSON.stringify({
        count: filtered.length,
        layers,
        prompts: filtered.map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          mode: r.mode,
          origin: r.origin,
          layer: r.layer,
          lead_skill: r.bridge?.lead_skill || null,
          slots: r.slots || [],
        })),
      }, null, 2));
    } else {
      for (const r of filtered) {
        const badge = r.layer === 'public' ? '' : ` [${r.layer}]`;
        console.log(`${r.id.padEnd(18)} ${r.category.padEnd(32)} ${r.title}${badge}`);
      }
    }
    return 0;
  }

  if (cmd === 'search') {
    const query = getPositionalArgs(rest).join(' ');
    const limit = Number(getFlagValue(rest, '--limit') || 10);
    const { entries } = loadMergedCatalog(REPO_ROOT, resolveCatalogOpts(rest));
    const hits = searchCatalog(entries, query, { limit });
    if (rest.includes('--json')) {
      console.log(JSON.stringify({
        query,
        count: hits.length,
        results: hits.map((h) => ({
          id: h.row.id,
          title: h.row.title,
          category: h.row.category,
          score: h.score,
          layer: h.row.layer,
          lead_skill: h.row.bridge?.lead_skill || null,
        })),
      }, null, 2));
    } else {
      for (const h of hits) {
        console.log(`${h.row.id.padEnd(18)} (${String(h.score).padStart(4)}) ${h.row.category} / ${h.row.title}`);
      }
    }
    return 0;
  }

  if (cmd === 'show' || cmd === 'bridge') {
    const id = getPositionalArgs(rest)[0];
    if (!id) {
      console.error(`Usage: cec-prompts ${cmd} <id> [options]`);
      return 1;
    }
    return handleShowOrBridge(id, rest, cmd === 'bridge');
  }

  if (cmd === 'digest') {
    const rawText = readInputText(rest);
    const digested = digestBrainDump(rawText);
    if (rest.includes('--json')) {
      console.log(JSON.stringify(digested, null, 2));
    } else {
      console.log(formatDigestedSummary(digested));
    }
    return 0;
  }

  if (cmd === 'route') {
    const rawText = readInputText(rest);
    const limit = Number(getFlagValue(rest, '--limit') || 3);
    const category = getFlagValue(rest, '--category');
    const { entries } = loadMergedCatalog(REPO_ROOT, resolveCatalogOpts(rest));
    const res = routePrompt(entries, rawText, { limit, category });
    const cleanRes = { ...res };
    delete cleanRes.matched_entry;
    delete cleanRes.scored_all;
    if (rest.includes('--json')) {
      console.log(JSON.stringify(cleanRes, null, 2));
    } else {
      console.log(res.matched ? `${res.matched} (confidence ${res.confidence}) - ${res.reason}` : res.reason);
      if (res.next_question) console.log(`Question: ${res.next_question}`);
    }
    return 0;
  }

  if (cmd === 'enhance' || cmd === 'chain') {
    return handleEnhance(rest, { forceMultiAlias: cmd === 'chain' });
  }

  if (cmd === 'env') {
    const env = scanLocalEnvironment({
      repoRoot: REPO_ROOT,
      skillsRoot: getFlagValue(rest, '--skills-root'),
      mcpConfigPath: getFlagValue(rest, '--mcp-config'),
    });
    const out = {
      elapsed_ms: env.elapsed_ms,
      cec_harness: env.cec_harness,
      skill_roots: env.skill_roots,
      skills_count: env.skills_count,
      active_skills_count: env.active_skills_count,
      dmi_skills_count: env.dmi_skills_count,
      mcp_servers: env.mcp_servers,
      clis: env.clis,
    };
    if (rest.includes('--json')) {
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(`Scanned local environment in ${out.elapsed_ms}ms`);
      console.log(`- cec-harness: ${out.cec_harness.installed ? out.cec_harness.bin : 'not detected'}`);
      console.log(`- Skills: ${out.skills_count} (${out.active_skills_count} active, ${out.dmi_skills_count} DMI)`);
      console.log(`- MCP servers: ${out.mcp_servers.length ? out.mcp_servers.join(', ') : 'none'}`);
      console.log(`- Local CLIs: ${Object.keys(out.clis).sort().join(', ') || 'none'}`);
    }
    return 0;
  }

  if (cmd === 'new') {
    const spec = getPositionalArgs(rest)[0];
    const res = scaffoldPrompt({
      repoRoot: REPO_ROOT,
      targetSpec: spec,
      title: getFlagValue(rest, '--title'),
      mode: getFlagValue(rest, '--mode') || 'task',
      local: rest.includes('--local') || !rest.includes('--public'),
      dryRun: rest.includes('--dry-run'),
      ...(getFlagValue(rest, '--local-dir') ? { userLocalDir: path.resolve(getFlagValue(rest, '--local-dir')) } : {}),
    });
    console.log(JSON.stringify(res, null, 2));
    return 0;
  }

  if (cmd === 'install-skill') {
    const target = getFlagValue(rest, '--target');
    const mode = getFlagValue(rest, '--mode') || 'active';
    const res = installCompanionSkill({
      repoRoot: REPO_ROOT,
      ...(target ? { targetSkillsDir: target } : {}),
      mode,
      writePointer: !rest.includes('--no-pointer'),
      syncInventory: !rest.includes('--no-sync'),
      dryRun: rest.includes('--dry-run'),
      force: rest.includes('--force'),
    });
    console.log(JSON.stringify(res, null, 2));
    return 0;
  }

  if (cmd === 'validate') {
    const includeLocal = rest.includes('--include-local');
    const localDir = getFlagValue(rest, '--local-dir');
    const report = validateLibrary(REPO_ROOT, {
      includeLocal,
      ...(localDir ? { userLocalDir: path.resolve(localDir) } : {}),
    });
    console.log(JSON.stringify(report, null, 2));
    return report.status === 'PASS' ? 0 : 1;
  }

  if (cmd === 'scan') {
    const includeLocal = rest.includes('--include-local');
    const maxScore = Number(getFlagValue(rest, '--max-score') || 15);
    const localDir = getFlagValue(rest, '--local-dir');
    const report = scanPromptRepo(REPO_ROOT, {
      includeLocal,
      maxScore,
      ...(localDir ? { userLocalDir: path.resolve(localDir) } : {}),
    });
    console.log(JSON.stringify(report, null, 2));
    return report.status === 'PASS' ? 0 : 1;
  }

  if (cmd === 'eval') {
    const report = runRoutingEval(REPO_ROOT);
    console.log(JSON.stringify(report, null, 2));
    return report.status === 'PASS' ? 0 : 1;
  }

  if (cmd === 'doctor') {
    const report = runDoctor({
      repoRoot: REPO_ROOT,
      includeLocal: rest.includes('--include-local'),
      skillsRoot: getFlagValue(rest, '--skills-root'),
      maxScore: Number(getFlagValue(rest, '--max-score') || 15),
    });
    console.log(JSON.stringify(report, null, 2));
    return report.status === 'PASS' ? 0 : 1;
  }

  console.error(`[ERROR] Unknown command "${cmd}". Run "cec-prompts --help" for usage.`);
  return 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
