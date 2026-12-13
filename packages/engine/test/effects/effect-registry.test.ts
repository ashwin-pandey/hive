import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EFFECT_REGISTRY } from '../../src/effects/effect-registry';
import { applyLater } from '../../src/apply-later';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { clearWaitReason } from '../../src/effects/clear-wait-reason';
import { settleSession } from '../../src/effects/settle-session';
import { createWorktreeEffect } from '../../src/effects/ensure-task-worktree';
import { bumpBudget } from '../../src/effects/bump-budget';
import { classifyOutcomeEffect } from '../../src/effects/classify-outcome-effect';
import { kickEffect } from '../../src/effects/kick-effect';

const transitions = JSON.parse(readFileSync(fileURLToPath(new URL('../../../core/src/transitions.json', import.meta.url)), 'utf8'));

describe('EFFECT_REGISTRY', () => {
  it('has a function for every effect name used by transitions.json (48 names)', () => {
    const names = new Set<string>();
    for (const m of Object.values(transitions.machines) as Array<{ transitions: Array<{ effects: string[] }> }>) for (const tr of m.transitions) for (const e of tr.effects) names.add(e.split(':')[0]!);
    expect(names.size).toBe(48);
    for (const n of names) expect(typeof EFFECT_REGISTRY[n], n).toBe('function');
  });
  it('maps names to the effect functions of the spec', () => {
    expect(EFFECT_REGISTRY.clear_wait_reason).toBe(clearWaitReason);
    expect(EFFECT_REGISTRY.close_session).toBe(settleSession);
    expect(EFFECT_REGISTRY.create_worktree).toBe(createWorktreeEffect);
    expect(EFFECT_REGISTRY.bump_budget_if_budget_pause).toBe(bumpBudget);
    expect(EFFECT_REGISTRY.classify_outcome).toBe(classifyOutcomeEffect);
    expect(EFFECT_REGISTRY.run_exit_check).toBe(kickEffect);
    expect(EFFECT_REGISTRY.run_final_check).toBe(kickEffect);
  });
});

describe('applyLater', () => {
  it('applies one event in its own transaction with the real registry', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready', wait_reason: 'waiting_slot' });
    const r = await applyLater(env.ctx).task('r-000001.t1', 'cancel', { expected_from: 'ready' });
    expect(r).toMatchObject({ applied: true, to: 'cancelled' });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
    expect(env.git.callsOf('removeWorktree').length).toBe(1);
  });
});
