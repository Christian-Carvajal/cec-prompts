import fs from 'node:fs';
import path from 'node:path';
import { validateLibrary } from './validate.mjs';
import { scanPromptRepo } from './scanner.mjs';
import { scanLocalEnvironment } from './env-scan.mjs';
import { loadMergedCatalog, defaultUserLocalDir } from './overlay.mjs';
import { planPromptChain } from './router.mjs';
import { digestBrainDump } from './digest.mjs';

export function runRoutingEval(repoRoot, { casesPath = '' } = {}) {
  const root = path.resolve(repoRoot);
  const fp = casesPath || path.join(root, 'tests', 'routing-cases.json');
  if (!fs.existsSync(fp)) {
    return { status: 'SKIP', total: 0, passed: 0, failed: 0, accuracy_pct: 0, failures: [] };
  }
  const cases = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const { entries } = loadMergedCatalog(root, { includeLocal: false });

  let passed = 0;
  const failures = [];

  for (const c of cases) {
    const plan = planPromptChain(entries, c.input, { maxStages: c.max_stages || 4 });
    const digested = digestBrainDump(c.input);

    let ok = true;
    const reasons = [];

    if (c.expect_matched === null) {
      if (plan.matched !== null) {
        ok = false;
        reasons.push(`expected null, got "${plan.matched}"`);
      }
    } else if (Array.isArray(c.expect_any)) {
      if (!c.expect_any.includes(plan.matched)) {
        ok = false;
        reasons.push(`expected one of [${c.expect_any.join(', ')}], got "${plan.matched}"`);
      }
    } else if (plan.matched !== c.expect_matched) {
      ok = false;
      reasons.push(`expected "${c.expect_matched}", got "${plan.matched}"`);
    }

    if (Array.isArray(c.expect_chain_includes)) {
      const stageIds = new Set(plan.stages.map((s) => s.id));
      for (const reqId of c.expect_chain_includes) {
        if (!stageIds.has(reqId)) {
          ok = false;
          reasons.push(`missing chained stage "${reqId}" (got [${[...stageIds].join(', ')}])`);
        }
      }
    }

    if (typeof c.expect_max_stages === 'number' && plan.stages.length > c.expect_max_stages) {
      ok = false;
      reasons.push(`over-chained: got ${plan.stages.length} stages (max ${c.expect_max_stages})`);
    }

    if (Array.isArray(c.expect_constraints_include)) {
      const joined = digested.hard_constraints.join(' ').toLowerCase();
      for (const kw of c.expect_constraints_include) {
        if (!joined.includes(kw.toLowerCase())) {
          ok = false;
          reasons.push(`missing digested constraint keyword "${kw}"`);
        }
      }
    }

    if (Array.isArray(c.expect_phase_skills_include)) {
      const phaseSkills = new Set();
      for (const st of plan.stages) {
        const phases = Array.isArray(st.entry?.bridge?.phases) ? st.entry.bridge.phases : [];
        for (const ph of phases) {
          if (ph.lead_skill) phaseSkills.add(ph.lead_skill);
          for (const sp of (ph.specialist_skills || [])) phaseSkills.add(sp);
        }
      }
      for (const reqSkill of c.expect_phase_skills_include) {
        if (!phaseSkills.has(reqSkill)) {
          ok = false;
          reasons.push(`missing phased bridge skill "${reqSkill}" (got [${[...phaseSkills].join(', ')}])`);
        }
      }
    }

    if (ok) passed += 1;
    else {
      failures.push({
        id: c.id,
        input: c.input,
        got_matched: plan.matched,
        got_stages: plan.stages.map((s) => s.id),
        reasons,
      });
    }
  }

  const total = cases.length;
  const accuracy = total > 0 ? Number(((passed / total) * 100).toFixed(1)) : 0;
  return {
    status: accuracy >= 90 ? 'PASS' : 'FAIL',
    total,
    passed,
    failed: failures.length,
    accuracy_pct: accuracy,
    failures,
  };
}

export function runDoctor({
  repoRoot,
  includeLocal = true,
  skillsRoot = '',
  maxScore = 15,
  userLocalDir = defaultUserLocalDir(),
} = {}) {
  const root = path.resolve(repoRoot);
  const validation = validateLibrary(root, { includeLocal, userLocalDir });
  const security = scanPromptRepo(root, { maxScore, includeLocal, userLocalDir });
  const routingEval = runRoutingEval(root);
  const env = scanLocalEnvironment({ repoRoot: root, skillsRoot });
  const merged = loadMergedCatalog(root, { includeLocal, userLocalDir });

  const ok =
    validation.status === 'PASS' &&
    security.status === 'PASS' &&
    routingEval.status !== 'FAIL';

  return {
    node_version: process.version,
    repo_root: root,
    status: ok ? 'PASS' : 'FAIL',
    catalog: {
      total_resolved: merged.entries.length,
      layers: merged.layers,
    },
    validation: {
      status: validation.status,
      prompt_count: validation.prompt_count,
      categories_count: validation.categories_count,
      errors_count: validation.errors.length,
      errors: validation.errors,
    },
    security_scan: {
      status: security.status,
      files_scanned: security.files_scanned,
      max_score_observed: security.max_score_observed,
      findings_count: security.findings_count,
    },
    routing_eval: {
      status: routingEval.status,
      total: routingEval.total,
      passed: routingEval.passed,
      accuracy_pct: routingEval.accuracy_pct,
    },
    local_env: {
      elapsed_ms: env.elapsed_ms,
      cec_harness_installed: env.cec_harness.installed,
      skills_count: env.skills_count,
      mcp_servers: env.mcp_servers,
      clis_found: Object.keys(env.clis).sort(),
    },
  };
}
