import { describe, it, expect, afterEach } from 'vitest';
import { createWorld, type World } from '../helpers/world';

let w: World | null = null;
afterEach(async () => { await w?.cleanup(); w = null; });
const T = 120000;
const RESET = 1800003600000; // fixed in fake-scenarios/limit_hit_reset.jsonl (FAKE_T0 + 1 h)

describe('engine-spec 19 scenario 7: limit hit mid-task', () => {
  it('the task waits until the reset time without using an attempt, then runs again and finishes', async () => {
    w = await createWorld({ tasks: 1 });
    w.useScenario('both', 'limit_hit_reset');
    await w.start();
    await w.until(() => w!.task(1).wait_reason === 'limit');
    const t = w.task(1);
    expect(t).toMatchObject({ state: 'ready', wait_until: RESET, attempt: 0, infra_attempt: 0 });
    expect(w.events('limit.hit').length).toBeGreaterThanOrEqual(1);
    expect(w.db.read.listAccounts().some((a) => a.limit_until === RESET)).toBe(true);
    w.useScenario('both', 'pass');
    w.clock.setNow(RESET + 1);
    await w.until(() => w!.runState() === 'done');
    expect(w.task(1).wait_reason).toBeNull();
    expect(w.taskState(1)).toBe('merged');
  }, T);
});

describe('engine-spec 19 scenario 17: the machine sleeps', () => {
  it('a gap above 15000 ms between ticks writes tick.gap with extended true', async () => {
    w = await createWorld({ tasks: 1 });
    await w.start();
    await w.step();
    w.clock.advance(20000);
    await w.step();
    const gaps = w.events('tick.gap');
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.payload.extended).toBe(true);
    expect(gaps[0]!.payload.gap_ms).toBeGreaterThanOrEqual(20000);
  }, T);

  it('a gap of exactly the normal tick interval writes no tick.gap', async () => {
    w = await createWorld({ tasks: 1 });
    await w.start();
    await w.step();
    await w.step();
    expect(w.events('tick.gap')).toHaveLength(0);
  }, T);
});
