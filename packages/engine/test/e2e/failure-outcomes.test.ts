import { describe, it, expect, afterEach } from 'vitest';
import { createWorld, type World } from '../helpers/world';

let w: World | null = null;
afterEach(async () => { await w?.cleanup(); w = null; });
const T = 120000;
const needsYou = (world: World): boolean => world.taskState(1) === 'needs_you';

describe('engine-spec 19 scenario 3: the builder keeps failing the exit check', () => {
  it('three protected-file failures end in needs_you attempts_exhausted; retryTask resets the counters', async () => {
    w = await createWorld({ tasks: 1 });
    w.useScenario('both', 'quality_failure');
    await w.start();
    await w.until(() => needsYou(w!));
    const t = w.task(1);
    expect(t).toMatchObject({ state: 'needs_you', needs_reason: 'attempts_exhausted', attempt: 3 });
    expect(w.events('check.recorded').some((e) => e.payload.kind === 'protected' && e.payload.status === 'fail')).toBe(true);
    w.useScenario('both', 'pass');
    expect(await w.engine.retryTask(w.taskId(1), 'Leave package.json alone')).toEqual({ ok: true });
    const after = w.task(1);
    expect(after).toMatchObject({ attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null });
    expect(after.state).not.toBe('needs_you');
  }, T);
});

describe('engine-spec 19 scenario 13: repeated crashes', () => {
  it('three crashed builds end in needs_you infra_exhausted', async () => {
    w = await createWorld({ tasks: 1 });
    w.useScenario('both', 'crash');
    await w.start();
    await w.until(() => needsYou(w!));
    const t = w.task(1);
    expect(t).toMatchObject({ needs_reason: 'infra_exhausted', infra_attempt: 3, attempt: 0 });
    expect(t.last_failure).toMatch(/^Infrastructure failed 3 times/);
  }, T);
});

describe('engine-spec 19 scenario 15: invalid result file', () => {
  it('the first invalid result is a free format retry; later ones use attempts until attempts_exhausted', async () => {
    w = await createWorld({ tasks: 1 });
    w.useScenario('both', 'invalid_result');
    await w.start();
    await w.until(() => w!.task(1).format_retries === 1);
    expect(w.task(1).attempt).toBe(0);
    expect(w.task(1).last_failure).toContain('Your result file was invalid');
    await w.until(() => needsYou(w!));
    expect(w.task(1)).toMatchObject({ needs_reason: 'attempts_exhausted', attempt: 3, format_retries: 1 });
  }, T);
});

describe('engine-spec 19 scenario 16: permission blocked', () => {
  it('a denied command with no result file is needs_you permission_blocked without using an attempt; dependents stay blocked', async () => {
    w = await createWorld({ tasks: 2, deps: [[2, 1]] });
    w.useScenario('both', 'permission_denied');
    await w.start();
    await w.until(() => needsYou(w!));
    expect(w.task(1)).toMatchObject({ needs_reason: 'permission_blocked', attempt: 0, infra_attempt: 0 });
    expect(w.taskState(2)).toBe('blocked');
    expect(w.runState()).toBe('running');
  }, T);
});
