// Reference implementation of generatePolicy (policy-spec.md section 3). Zero dependencies.
// Used by validate-exit.mjs to check policy-golden/*.json. Production code uses picomatch (core compileGlobs) instead of globToRegExp.
import { readFileSync } from 'node:fs';
import { QA_TEST_GLOBS } from './qa-test-globs.mjs';
const preset = JSON.parse(readFileSync(new URL('../preset-strict.json', import.meta.url), 'utf8'));
const RUN_ID = /^r-[0-9a-hjkmnp-tv-z]{6}$/;
const TASK_ID = /^r-[0-9a-hjkmnp-tv-z]{6}\.t[1-9][0-9]*$/;
export class PolicyError extends Error { constructor(code, detail) { super(code + ': ' + detail); this.code = code; this.detail = detail; } }

export function globToRegExp(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        if (g[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

export function expandBraces(g) {
  const groups = (g.match(/\{[^{}]*\}/g) ?? []);
  if (/[{}]/.test(g.replace(/\{[^{}]*\}/g, ''))) throw new PolicyError('unsupported_glob', g);
  if (groups.length > preset.max_brace_groups) throw new PolicyError('unsupported_glob', g);
  let out = [g];
  for (const grp of groups) {
    const alts = grp.slice(1, -1).split(',');
    if (alts.length < 2 || alts.some((a) => a === '' || a.includes('..'))) throw new PolicyError('unsupported_glob', g);
    out = out.flatMap((s) => alts.map((a) => s.replace(grp, a)));
    if (out.length > preset.max_brace_expansions) throw new PolicyError('unsupported_glob', g);
  }
  return out;
}

function checkGlob(g) {
  if (typeof g !== 'string' || g === '' || g.length > 200) throw new PolicyError('unsafe_glob', String(g));
  if (/^[\/!~]/.test(g) || g.startsWith('./') || /[\\\u0000-\u001f]/.test(g) || g.split('/').includes('..')) throw new PolicyError('unsafe_glob', g);
  if (/[@!+?*]\(/.test(g)) throw new PolicyError('unsupported_glob', g);
}

function bashPatternMatches(pattern, cmd) {
  const inner = pattern.slice(5, -1); // Bash(<inner>)
  if (!inner.endsWith('*')) return cmd === inner;
  const prefix = inner.slice(0, -1);
  return cmd.startsWith(prefix) || (prefix.endsWith(' ') && cmd === prefix.trimEnd());
}

function dedupe(list) { return [...new Set(list)]; }

export function generatePolicy(input) {
  const { runId, role, home } = input;
  const contract = role === 'planner' && !input.contract ? { scope: { allow: [], deny: [] }, protected: [], creates: [], allow_empty: true, checks: [] } : input.contract;
  const taskId = role === 'planner' && (input.taskId === null || input.taskId === undefined) ? 'plan' : input.taskId;
  if (input.preset !== 'strict') throw new PolicyError('unknown_preset', String(input.preset));
  if (!['builder', 'qa', 'planner'].includes(role)) throw new PolicyError('invalid_role', String(role));
  if (!RUN_ID.test(runId)) throw new PolicyError('invalid_id', runId);
  if (role === 'planner' ? taskId !== 'plan' : !(TASK_ID.test(taskId) && taskId.startsWith(runId + '.'))) throw new PolicyError('invalid_id', taskId);

  const allow = [...preset.read_allow];
  const denyScope = [];
  const denyProtected = [];
  if (role === 'builder') {
    for (const g of contract.scope.allow) {
      checkGlob(g);
      for (const e of expandBraces(g)) {
        const re = globToRegExp(e);
        if (preset.reserved_probe_paths.some((p) => re.test(p))) throw new PolicyError('reserved_glob', g);
        allow.push(`Edit(${e})`);
      }
    }
    for (const g of contract.scope.deny) {
      checkGlob(g);
      for (const e of expandBraces(g)) denyScope.push(`Edit(${e})`);
    }
  } else if (role === 'qa') {
    for (const g of QA_TEST_GLOBS) allow.push(`Edit(${g})`);
  }
  if (role !== 'planner') {
    allow.push(...preset.output_allow, ...preset.git_read_allow);
    if (role === 'builder') allow.push(preset.builder_merge_allow.replace('{runId}', runId));
    for (const p of contract.protected) {
      checkGlob(p);
      for (const e of expandBraces(p)) {
        const re = globToRegExp(e);
        if (contract.creates.some((c) => re.test(c))) continue; // rule P3
        denyProtected.push(`Edit(${e})`);
      }
    }
  }
  const deny = dedupe([...preset.static_deny_paths, ...denyScope, ...denyProtected, ...preset.static_deny_bash]);

  if (role !== 'planner') {
    const safe = new RegExp(preset.safe_arg_pattern);
    for (const c of contract.checks) {
      const a = c.argv;
      if (!a.every((x) => safe.test(x))) continue;
      const base = a[0].split('/').pop();
      if (preset.never_allow_argv0.includes(base)) continue;
      const cmd = a.join(' ');
      const pattern = `Bash(${cmd})`;
      if (pattern.length > preset.max_pattern_length) continue;
      if (deny.some((d) => d.startsWith('Bash(') && bashPatternMatches(d, cmd))) continue;
      allow.push(pattern);
    }
  }
  const allowedTools = dedupe(allow);
  const h = home.replace(/\/+$/, '');
  return {
    allowedTools,
    disallowedTools: deny,
    settingsPath: `${h}/runs/${runId}/policy/${taskId}.settings.json`,
    settingsJson: { permissions: { allow: allowedTools, deny } },
  };
}
