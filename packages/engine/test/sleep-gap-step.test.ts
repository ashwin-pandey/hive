import { describe, it, expect } from 'vitest';
import type { AgentRun, SessionId } from '@orch/core';
import { createTestEnv, type TestEnv } from '../src/testing/test-env';
import { sleepGapStep } from '../src/sleep-gap-step';

function addLive(env: TestEnv, id: SessionId, deadline: number): { get: () => number } {
  let d = deadline;
  const run: AgentRun = { pid: 1, finished: new Promise(() => {}), getDeadlineMono: () => d, setDeadlineMono: (v: number) => { d = v; } };
  env.state.live.set(id, { id, run, adapter: env.adapter, taskId: null, runId: 'r-000001', role: 'builder', buffer: [], flushTimer: null, startedMono: 0 });
  return { get: () => d };
}
const gapEvents = (env: TestEnv) => env.db.tables.events.filter((e) => e.kind === 'tick.gap');

describe('sleepGapStep', () => {
  it('scenario 17: a 20 minute sleep extends every live deadline by the gap and writes tick.gap', () => {
    const env = createTestEnv();
    const t0 = env.clock.now();
    const a = addLive(env, 's_00000001', 1200000);
    const b = addLive(env, 's_00000002', 1500000);
    env.state.lastTickMs = t0;
    const now = t0 + 1201000;
    sleepGapStep(env.ctx, now);
    expect(a.get()).toBe(1200000 + 1201000);
    expect(b.get()).toBe(1500000 + 1201000);
    expect(gapEvents(env).map((e) => e.payload)).toEqual([{ gap_ms: 1201000, extended: true }]);
    expect(env.log.find('tick.gap').length).toBe(1);
    expect(env.state.lastTickMs).toBe(now);
  });
  it('a gap of exactly 15000 ms extends nothing and writes no event', () => {
    const env = createTestEnv();
    const t0 = env.clock.now();
    const a = addLive(env, 's_00000001', 1000);
    env.state.lastTickMs = t0;
    sleepGapStep(env.ctx, t0 + 15000);
    expect(a.get()).toBe(1000);
    expect(gapEvents(env).length).toBe(0);
    expect(env.state.lastTickMs).toBe(t0 + 15000);
  });
  it('the first tick (lastTickMs null) extends nothing but records the time', () => {
    const env = createTestEnv();
    const a = addLive(env, 's_00000001', 1000);
    sleepGapStep(env.ctx, 1800000099999);
    expect(a.get()).toBe(1000);
    expect(gapEvents(env).length).toBe(0);
    expect(env.state.lastTickMs).toBe(1800000099999);
  });
  it('a clock set back is a gap of 0', () => {
    const env = createTestEnv();
    const a = addLive(env, 's_00000001', 1000);
    env.state.lastTickMs = 1800000099999;
    sleepGapStep(env.ctx, 1800000000000);
    expect(a.get()).toBe(1000);
    expect(env.state.lastTickMs).toBe(1800000000000);
  });
});
