import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Config } from '@orch/core/ports';
import { makeOrchPaths } from '@orch/core/make-orch-paths';
import { createDb } from '@orch/store/create-db';
import { composeEngineDeps } from '../../src/node-ports/compose-engine-deps';
import { createNodeClock } from '../../src/node-ports/create-node-clock';
import { createNodeRng } from '../../src/node-ports/create-node-rng';
import { createNodeTimers } from '../../src/node-ports/create-node-timers';
import { createNodeExec } from '@orch/git/exec/node-exec';
import { createNodeFs } from '@orch/git/exec/node-fs';

const config = JSON.parse(readFileSync(new URL('../../../core/src/config.defaults.json', import.meta.url), 'utf8')) as Config;
const lines: string[] = [];
const log = { debug: () => undefined, info: (m: string) => { lines.push(m); }, warn: () => undefined, error: () => undefined };

function build() {
  const cfg = { ...config, home: '/h/orch' };
  const db = createDb(':memory:');
  const deps = composeEngineDeps({
    db, clock: createNodeClock(), rng: createNodeRng(), fs: createNodeFs(), exec: createNodeExec(), log, timers: createNodeTimers(),
    sleep: async () => undefined, config: cfg, paths: makeOrchPaths('/h/orch'), claudeBin: '/usr/local/bin/claude',
    scenariosDir: '/s', scratchDir: '/h/orch/scratch', processEnv: { PATH: '/usr/bin', HOME: '/Users/a' }, execDir: '/usr/local/bin',
    prompts: { data: { templates: { planner: 'p', plan_review: 'r', plan_revise: 'v', builder: 'b', qa: 'q' }, table: new Map() }, universalDefault: 'UNI' },
  });
  return { deps, db };
}

describe('composeEngineDeps', () => {
  it('passes the given ports through unchanged and exposes every EngineDeps field', () => {
    const { deps, db } = build();
    expect(deps.db).toBe(db);
    expect(deps.claudeBin).toBe('/usr/local/bin/claude');
    expect(deps.universalDefault).toBe('UNI');
    expect(deps.config.home).toBe('/h/orch');
    expect(Object.keys(deps).sort()).toEqual(['adapters', 'claudeBin', 'clock', 'config', 'db', 'exec', 'exit', 'fs', 'git', 'log', 'memory', 'paths', 'policy', 'prompts', 'rng', 'timers', 'universalDefault', 'usage']);
  });
  it('builds an adapter for every provider', () => {
    const { deps } = build();
    expect(Object.keys(deps.adapters).sort()).toEqual(['antigravity', 'claude_code', 'codex', 'fake']);
    expect(deps.adapters.claude_code.provider).toBe('claude_code');
    expect(deps.adapters.antigravity.provider).toBe('antigravity');
    expect(deps.adapters.codex.provider).toBe('codex');
    expect(deps.adapters.fake.provider).toBe('fake');
  });
  it('builds the ops: every method named in ports.ts is a function', () => {
    const { deps } = build();
    for (const m of ['ensureBare', 'fetchBase', 'createRunBranch', 'addWorktree', 'finalCommit', 'mergeTask', 'pushRun', 'createPr', 'findPr']) expect(typeof (deps.git as unknown as Record<string, unknown>)[m]).toBe('function');
    for (const m of ['scopeCheck', 'runContract', 'runFinalCheck', 'classifyQa', 'qaScopeCheck']) expect(typeof (deps.exit as unknown as Record<string, unknown>)[m]).toBe('function');
    expect(typeof deps.memory.appendNotes).toBe('function');
    expect(typeof deps.usage.parseLimitMessage).toBe('function');
    expect(typeof deps.prompts.renderPrompt).toBe('function');
  });
  it('the policy home is config.home: the planner settings path is under <home>/runs/<run>/policy', () => {
    const { deps } = build();
    expect(deps.policy.generatePolicy(null, 'strict', 'r-4kx9m2', null, 'planner').settingsPath).toBe('/h/orch/runs/r-4kx9m2/policy/plan.settings.json');
  });
});
