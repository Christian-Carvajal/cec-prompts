import { fuzzyMatchLocalSkills } from './env-scan.mjs';

function resolveSkillPair(desiredLead, desiredSpecs, entry, env, { allowLocalFallback = true } = {}) {
  const skillsMap = env.skills_map || new Map();
  const cappedSpecs = Array.isArray(desiredSpecs) ? desiredSpecs.slice(0, 2) : [];

  const resolvedLead = desiredLead
    ? (() => {
        const hit = skillsMap.get(desiredLead);
        if (hit) {
          return {
            name: hit.name,
            status: hit.dmi ? 'installed_dmi' : 'installed',
            path: hit.path,
          };
        }
        if (allowLocalFallback) {
          const fallback = fuzzyMatchLocalSkills(entry, skillsMap, { limit: 1 })[0];
          if (fallback) {
            return {
              name: fallback.name,
              requested: desiredLead,
              status: 'local_match',
              path: fallback.path,
            };
          }
        }
        return {
          name: desiredLead,
          status: 'not_installed_fallback',
          path: null,
        };
      })()
    : null;

  const exclude = new Set(resolvedLead ? [resolvedLead.name] : []);
  const resolvedSpecs = [];
  for (const spec of cappedSpecs) {
    const hit = skillsMap.get(spec);
    if (hit) {
      exclude.add(hit.name);
      resolvedSpecs.push({
        name: hit.name,
        status: hit.dmi ? 'installed_dmi' : 'installed',
        path: hit.path,
      });
    } else {
      resolvedSpecs.push({
        name: spec,
        status: 'not_installed_fallback',
        path: null,
      });
    }
  }

  // If no named cec-harness specialists were installed, try matching up to 2 custom local skills
  if (allowLocalFallback && resolvedSpecs.every((s) => s.status === 'not_installed_fallback') && skillsMap.size > 0) {
    const localAlts = fuzzyMatchLocalSkills(entry, skillsMap, { exclude, limit: 2 });
    if (localAlts.length > 0) {
      return {
        lead: resolvedLead,
        specialists: localAlts.map((a) => ({
          name: a.name,
          status: 'local_match',
          path: a.path,
        })),
      };
    }
  }

  return {
    lead: resolvedLead,
    specialists: resolvedSpecs,
  };
}

function resolveSkillPlan(entry, env) {
  const bridge = entry.bridge || {};
  return resolveSkillPair(bridge.lead_skill || '', bridge.specialist_skills || [], entry, env, {
    allowLocalFallback: true,
  });
}

function resolvePhasePlans(entry, env) {
  const phases = Array.isArray(entry.bridge?.phases) ? entry.bridge.phases : [];
  return phases.map((ph, idx) => ({
    phase: typeof ph.phase === 'number' ? ph.phase : idx,
    name: ph.name || `Phase ${idx}`,
    skills: resolveSkillPair(ph.lead_skill || '', ph.specialist_skills || [], entry, env, {
      allowLocalFallback: false,
    }),
    notes: ph.notes || '',
  }));
}

function resolveToolsForEntry(entry, env) {
  const bridge = entry.bridge || {};
  const configuredMcps = new Set(env.mcp_servers || []);
  const availableClis = env.clis || {};

  const mcps = (Array.isArray(bridge.mcps) ? bridge.mcps : []).map((name) => ({
    name,
    status: configuredMcps.has(name) ? 'configured' : 'not_configured',
  }));

  const clis = (Array.isArray(bridge.clis) ? bridge.clis : []).map((name) => ({
    name,
    status: availableClis[name] ? 'available' : 'missing',
  }));

  const verifyCommands = (Array.isArray(bridge.verify_commands) ? bridge.verify_commands : []).map((cmd) => {
    const needsCec = /^cec\s+/i.test(cmd);
    const available = needsCec ? Boolean(env.cec_harness?.installed) : true;
    return {
      command: cmd,
      status: available ? 'ready' : 'requires_cec_harness_or_native_fallback',
    };
  });

  return { mcps, clis, verify_commands: verifyCommands };
}

function formatSkillBadge(s) {
  if (!s) return 'none (work directly)';
  if (s.status === 'installed') return `${s.name} [installed]`;
  if (s.status === 'installed_dmi') return `${s.name} [installed, DMI]`;
  if (s.status === 'local_match') return `${s.name} [local-match]`;
  return `${s.name} [not installed -> native fallback]`;
}

export function buildExecutionPlan(stages, env, digested = null) {
  const stagePlans = stages.map((st) => {
    const skillPlan = resolveSkillPlan(st.entry, env);
    const phasePlans = resolvePhasePlans(st.entry, env);
    const toolPlan = resolveToolsForEntry(st.entry, env);
    return {
      stage: st.stage,
      role: st.role,
      id: st.id,
      title: st.entry.title,
      category: st.entry.category,
      tier: st.entry.bridge?.tier ?? 2,
      check: st.entry.check,
      signals: st.signals || [],
      skills: skillPlan,
      ...(phasePlans.length > 0 ? { phases: phasePlans } : {}),
      mcps: toolPlan.mcps,
      clis: toolPlan.clis,
      verify_commands: toolPlan.verify_commands,
      expand_command: `cec-prompts show ${st.id} --bridge`,
    };
  });

  const primary = stagePlans[0];
  const primarySkillsSummary = [
    primary?.skills.lead?.name,
    ...(primary?.skills.specialists || []).map((s) => s.name),
  ].filter(Boolean).join(' + ') || 'native';

  const activationBanner = primary
    ? `Using prompt: ${primary.id} (${primary.category})${stagePlans.length > 1 ? ` + ${stagePlans.length - 1} chained stage(s)` : ''} | Skills: ${primarySkillsSummary}`
    : '';

  return {
    activation_banner: activationBanner,
    cec_harness_detected: Boolean(env.cec_harness?.installed),
    stages: stagePlans,
    digested,
  };
}

export function renderBridgeEnvelope(plan) {
  const lines = [];
  lines.push('---');
  lines.push('## Workspace Execution Plan (Auto-Detected Local Capabilities)');
  lines.push('');
  lines.push(`Activation notice: \`${plan.activation_banner}\``);
  lines.push('');

  if (plan.digested) {
    lines.push('### Pre-Execution Spec Lock (Digest & Expand)');
    lines.push('Before editing files or executing commands:');
    lines.push(`1. Expand any vague requirements into concrete, testable criteria${plan.digested.vague_terms?.length ? ` (flagged: ${plan.digested.vague_terms.map((v) => v.term).join(', ')})` : ''}.`);
    if (plan.digested.hard_constraints?.length) {
      lines.push(`2. Pin these non-negotiable constraints: ${plan.digested.hard_constraints.join('; ')}.`);
    } else {
      lines.push('2. Pin any explicit user constraints and scope boundaries.');
    }
    lines.push('3. Output a concise 5-line Digested Brief (Goal, Expanded Specs, Hard Constraints, Active Stage/Tools, Falsifiable Check) and begin Stage 1 immediately.');
    lines.push('4. Ask at most 2 concise questions (with recommended defaults) ONLY if a real blocker or contradiction would waste work.');
    lines.push('');
  }

  for (const st of plan.stages) {
    const header = st.stage === 1
      ? `### Stage 1 (Active Full Prompt): \`${st.id}\` - ${st.title} (Tier ${st.tier})`
      : `### Stage ${st.stage} (Chained Card): \`${st.id}\` - ${st.title} (Tier ${st.tier})`;
    lines.push(header);
    lines.push(`- Lead skill: ${formatSkillBadge(st.skills.lead)}`);
    if (st.skills.specialists.length > 0) {
      lines.push(`- Specialists: ${st.skills.specialists.map(formatSkillBadge).join(', ')}`);
    }
    if (Array.isArray(st.phases) && st.phases.length > 0) {
      lines.push('- Phased skill pipeline (read every `[installed, DMI]` `SKILL.md` before executing its phase):');
      for (const ph of st.phases) {
        const specs = ph.skills.specialists.length > 0
          ? ` + ${ph.skills.specialists.map(formatSkillBadge).join(', ')}`
          : '';
        const note = ph.notes ? ` -- ${ph.notes}` : '';
        lines.push(`  - Phase ${ph.phase} (${ph.name}): ${formatSkillBadge(ph.skills.lead)}${specs}${note}`);
      }
    }
    if (st.mcps.length > 0) {
      lines.push(`- MCP servers: ${st.mcps.map((m) => `${m.name} [${m.status}]`).join(', ')}`);
    }
    if (st.clis.length > 0) {
      lines.push(`- Local CLIs: ${st.clis.map((c) => `${c.name} [${c.status}]`).join(', ')}`);
    }
    if (st.verify_commands.length > 0) {
      lines.push(`- Verify gates: ${st.verify_commands.map((v) => v.command).join(' | ')}`);
    }
    lines.push(`- Falsifiable check: ${st.check}`);
    if (st.stage > 1) {
      lines.push(`- Expand when entering Stage ${st.stage}: \`${st.expand_command}\``);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
