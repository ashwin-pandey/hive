import { describe, it, expect, vi } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedSession } from '../../src/testing/seed';
import { tick } from '../../src/tick';
import { freeSlots } from '../../src/free-slots';

const rec = vi.hoisted(() => ({ calls: [] as unknown[][], fail: '' }));
const mk = (name: string, ret?: (a: unknown[]) => unknown) => (...a: unknown[]) => { rec.calls.push([name, ...a]); if (rec.fail === name) throw new Error('boom'); return ret ? ret(a) : undefined; };
vi.mock('../../src/sleep-gap-step', () => ({ sleepGapStep: (...a: unknown[]) => mk('sleep_gap')(...a) }));
vi.mock('../../src/expire-limit-waits', () => ({ expireLimitWaits: (...a: unknown[]) => mk('expire')(...a) }));
vi.mock('../../src/auto-resume-limit-paused-runs', () => ({ autoResumeLimitPausedRuns: async (...a: unknown[]) => mk('resume')(...a) }));
vi.mock('../../src/settle-ended-step', () => ({ settleEndedStep: async (...a: unknown[]) => mk('settle')(...a) }));
vi.mock('../../src/planning-step', () => ({ planningStep: async (c: unknown, s: number) => mk('planning')(c, s, 0) ?? s - 1 }));
vi.mock('../../src/promote-step', () => ({ promoteStep: async (...a: unknown[]) => mk('promote')(...a) ?? { promote: [], dispatch: [{ task_id: 'r-000001.t1', role: 'builder' }] } }));
vi.mock('../../src/dispatch-step', () => ({ dispatchStep: async (c: unknown, r: unknown, s: number, n: number) => mk('dispatch')(c, r, s, n) ?? s }));
vi.mock('../../src/jobs-step', () => ({ jobsStep: (...a: unknown[]) => mk('jobs')(...a) }));
vi.mock('../../src/budget-step', () => ({ budgetStep: async (...a: unknown[]) => mk('budget')(...a) }));
vi.mock('../../src/completion-step', () => ({ completionStep: async (...a: unknown[]) => mk('completion')(...a) }));

const names = () => rec.calls.map((c) => c[0]);
const reset = () => { rec.calls.length = 0; rec.fail = ''; };
describe('tick', () => {
  it('runs the nine steps in the order of the spec and threads the free slots through planning and dispatch', async () => {
    reset();
    const env = createTestEnv();
    seedRun(env.db); seedSession(env.db, { state: 'running' });
    expect(freeSlots(env.ctx)).toBe(3);
    await tick(env.ctx);
    expect(names()).toEqual(['sleep_gap', 'expire', 'resume', 'settle', 'planning', 'promote', 'dispatch', 'jobs', 'budget', 'completion']);
    expect(rec.calls.find((c) => c[0] === 'planning')![2]).toBe(3);
    const d = rec.calls.find((c) => c[0] === 'dispatch')!;
    expect(d[2]).toEqual({ promote: [], dispatch: [{ task_id: 'r-000001.t1', role: 'builder' }] });
    expect(d[3]).toBe(2);
    expect(d[4]).toBe(1800000000000);
    expect(env.state.tickRunning).toBe(false);
  });
  it('a failing step is logged and written as an error event, and the next steps still run', async () => {
    reset(); rec.fail = 'promote';
    const env = createTestEnv();
    seedRun(env.db);
    await expect(tick(env.ctx)).resolves.toBeUndefined();
    expect(names()).toEqual(['sleep_gap', 'expire', 'resume', 'settle', 'planning', 'promote', 'dispatch', 'jobs', 'budget', 'completion']);
    expect(env.log.find('tick.error')[0]!.fields).toEqual({ step: 'promote', error: 'boom' });
    expect(env.db.tables.events.filter((e) => e.kind === 'error').map((e) => e.payload)).toEqual([{ code: 'tick_step', message: 'boom', scope: 'tick:promote' }]);
    expect(env.state.tickRunning).toBe(false);
  });
  it('does nothing while shutting down or while another tick is running', async () => {
    reset();
    const env = createTestEnv();
    env.state.shuttingDown = true;
    await tick(env.ctx);
    env.state.shuttingDown = false; env.state.tickRunning = true;
    await tick(env.ctx);
    expect(rec.calls).toEqual([]);
    expect(env.state.tickRunning).toBe(true);
  });
  it('a throwing sleep-gap step does not stop the others', async () => {
    reset(); rec.fail = 'sleep_gap';
    const env = createTestEnv();
    await tick(env.ctx);
    expect(names().length).toBe(10);
    expect(env.log.find('tick.error')[0]!.fields).toMatchObject({ step: 'sleep_gap' });
  });
});
