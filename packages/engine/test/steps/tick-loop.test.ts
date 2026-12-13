import { describe, it, expect, vi } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { requestTick } from '../../src/request-tick';
import { startTickLoop } from '../../src/start-tick-loop';

const ticks = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../src/tick', () => ({ tick: async () => { ticks.n++; } }));
const flush = () => new Promise((r) => setImmediate(r));

describe('requestTick', () => {
  it('schedules one immediate tick and ignores further requests until it ran', async () => {
    ticks.n = 0;
    const env = createTestEnv();
    requestTick(env.ctx);
    requestTick(env.ctx);
    expect(env.timers.delays).toEqual([0]);
    expect(env.state.tickScheduled).toBe(true);
    env.timers.fire();
    await flush();
    expect(ticks.n).toBe(1);
    expect(env.state.tickScheduled).toBe(false);
    requestTick(env.ctx);
    expect(env.timers.delays).toEqual([0, 0]);
  });
  it('does nothing while a tick is running or while shutting down', () => {
    const env = createTestEnv();
    env.state.tickRunning = true;
    requestTick(env.ctx);
    env.state.tickRunning = false; env.state.shuttingDown = true;
    requestTick(env.ctx);
    expect(env.timers.count()).toBe(0);
  });
});
describe('startTickLoop', () => {
  it('runs a tick, then re-arms with tick_interval_ms, and stops re-arming during shutdown', async () => {
    ticks.n = 0;
    const env = createTestEnv();
    startTickLoop(env.ctx);
    expect(env.timers.delays).toEqual([0]);
    env.timers.fire();
    await flush();
    expect(ticks.n).toBe(1);
    expect(env.timers.delays).toEqual([0, 1000]);
    env.state.shuttingDown = true;
    env.timers.fire();
    await flush();
    expect(ticks.n).toBe(2);
    expect(env.timers.delays).toEqual([0, 1000]);
  });
});
