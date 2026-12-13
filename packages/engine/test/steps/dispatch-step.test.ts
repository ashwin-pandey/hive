import { describe, it, expect, vi } from 'vitest';
import type { ReadyOutput } from '@orch/core';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld, T0 } from '../../src/testing/seed';
import { dispatchStep } from '../../src/dispatch-step';

const launched = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock('../../src/launch-session', () => ({ launchSession: async (_ctx: unknown, h: { session: { id: string } }) => { launched.ids.push(h.session.id); } }));

const builder = (n: number) => ({ task_id: `r-000001.t${n}` as const, role: 'builder' as const });
const out = (...items: ReadyOutput['dispatch']): ReadyOutput => ({ promote: [], dispatch: items });
function setup(runOver: object = {}) {
  const env = createTestEnv();
  seedWorld(env.db); seedRun(env.db, runOver);
  launched.ids.length = 0;
  return env;
}
describe('dispatchStep (scenario 1)', () => {
  it('dispatches two builders to different profiles, spreading by running count, and launches both', async () => {
    const env = setup();
    seedTask(env.db, { n: 1, state: 'ready' }); seedTask(env.db, { n: 2, state: 'ready' });
    const slots = await dispatchStep(env.ctx, out(builder(1), builder(2)), 4, T0);
    expect(slots).toBe(2);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('building');
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('building');
    const s = [...env.db.tables.sessions.values()];
    expect(s.map((x) => [x.task_id, x.profile_id, x.state])).toEqual([['r-000001.t1', 'pf_000001', 'starting'], ['r-000001.t2', 'pf_000002', 'starting']]);
    expect(launched.ids.length).toBe(2);
  });
  it('stops when the slots run out', async () => {
    const env = setup();
    seedTask(env.db, { n: 1, state: 'ready' }); seedTask(env.db, { n: 2, state: 'ready' });
    expect(await dispatchStep(env.ctx, out(builder(1), builder(2)), 1, T0)).toBe(0);
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('ready');
    expect(await dispatchStep(env.ctx, out(builder(2)), 0, T0)).toBe(0);
    expect(env.db.tables.sessions.size).toBe(1);
  });
});
describe('dispatchStep (skips)', () => {
  it('skips a task that is no longer in the dispatched state, a cancelling run, and an exhausted budget', async () => {
    const env = setup({ session_budget: 1 });
    seedTask(env.db, { n: 1, state: 'cancelled' });
    expect(await dispatchStep(env.ctx, out(builder(1)), 4, T0)).toBe(4);
    env.db.tables.tasks.get('r-000001.t1')!.state = 'ready';
    env.state.cancelling.add('r-000001');
    expect(await dispatchStep(env.ctx, out(builder(1)), 4, T0)).toBe(4);
    env.state.cancelling.clear();
    seedSession(env.db, { task_id: 'r-000001.t1', state: 'closed', outcome: 'crashed', exit_reason: 'exited' });
    expect(await dispatchStep(env.ctx, out(builder(1)), 4, T0)).toBe(4);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    expect(env.db.tables.tasks.get('r-000001.t1')!.wait_reason).toBeNull();
    expect(launched.ids).toEqual([]);
  });
  it('skips a qa task that has a live session in this process', async () => {
    const env = setup();
    seedTask(env.db, { n: 1, state: 'qa' });
    env.state.live.set('s_00000077', { id: 's_00000077', run: {} as never, adapter: env.adapter, taskId: 'r-000001.t1', runId: 'r-000001', role: 'qa', buffer: [], flushTimer: null, startedMono: 0 });
    expect(await dispatchStep(env.ctx, out({ task_id: 'r-000001.t1', role: 'qa' }), 4, T0)).toBe(4);
    expect(env.db.tables.sessions.size).toBe(0);
  });
  it('no eligible profile sets the wait reason instead of dispatching (scenario 1 step 4: waiting_slot)', async () => {
    const env = setup();
    seedTask(env.db, { n: 1, state: 'qa' });
    seedSession(env.db, { task_id: 'r-000001.t1', profile_id: 'pf_000001', state: 'closed', outcome: 'done', exit_reason: 'exited', started_at: T0 - 100 });
    seedTask(env.db, { n: 2, state: 'building' });
    seedSession(env.db, { task_id: 'r-000001.t2', profile_id: 'pf_000002', state: 'running' });
    const slots = await dispatchStep(env.ctx, out({ task_id: 'r-000001.t1', role: 'qa' }), 3, T0);
    expect(slots).toBe(3);
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'qa', wait_reason: 'waiting_slot', wait_until: null });
    expect(env.db.tables.events.filter((e) => e.kind === 'task.wait_changed').length).toBe(1);
    expect(await dispatchStep(env.ctx, out({ task_id: 'r-000001.t1', role: 'qa' }), 3, T0)).toBe(3);
    expect(env.db.tables.events.filter((e) => e.kind === 'task.wait_changed').length).toBe(1);
  });
  it('a qa task is dispatched to a profile other than the builder profile', async () => {
    const env = setup();
    seedTask(env.db, { n: 1, state: 'qa' });
    seedSession(env.db, { task_id: 'r-000001.t1', profile_id: 'pf_000001', state: 'closed', outcome: 'done', exit_reason: 'exited', started_at: T0 - 100 });
    expect(await dispatchStep(env.ctx, out({ task_id: 'r-000001.t1', role: 'qa' }), 3, T0)).toBe(2);
    const qa = [...env.db.tables.sessions.values()].find((s) => s.role === 'qa')!;
    expect(qa.profile_id).toBe('pf_000002');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('qa');
  });
});
