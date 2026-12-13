import { describe, it, expect, afterEach } from 'vitest';
import { createWorld, type World } from '../helpers/world';

let w: World | null = null;
afterEach(async () => { await w?.cleanup(); w = null; });
const T = 120000;
const tree = (world: World): Promise<string[]> => world.rg.git(['--git-dir', world.rg.mirror, 'ls-tree', '-r', '--name-only', `orch/${world.runId}/run`]).then((s) => s.split('\n'));

describe('engine-spec 19 scenario 1: two independent tasks in parallel', () => {
  it('both tasks go through build, checks, QA and merge; the run finishes with a pull request', async () => {
    w = await createWorld({ tasks: 2 });
    w.useScenario('both', 'pass');
    await w.start();
    await w.until(() => w!.runState() === 'done');
    expect([1, 2].map((n) => w!.taskState(n))).toEqual(['merged', 'merged']);
    const run = w.db.read.getRun(w.runId)!;
    expect(run.pr_url).toBe('https://github.com/o/n/pull/1');
    expect(w.rg.gh.calls().filter((c) => c[0] === 'pr' && c[1] === 'create')).toHaveLength(1);
    expect(await w.rg.origin.sha(`orch/${w.runId}/run`)).toMatch(/^[0-9a-f]{40}$/);
    const files = await tree(w);
    expect(files).toContain(`src/${w.taskId(1)}.ts`);
    expect(files).toContain(`src/${w.taskId(2)}.ts`);
    const merges = w.events('merge.result');
    expect(merges.map((e) => e.payload.result)).toEqual(['ok', 'ok']);
    expect(w.events('check.recorded').length).toBeGreaterThanOrEqual(8);
    const sessions = w.db.read.listSessions({ run_id: w.runId });
    expect(sessions.filter((s) => s.role === 'builder')).toHaveLength(2);
    expect(sessions.filter((s) => s.role === 'qa')).toHaveLength(2);
    expect(sessions.every((s) => s.state === 'closed')).toBe(true);
  }, T);

  it('QA runs on a profile different from the builder profile (independence rule)', async () => {
    w = await createWorld({ tasks: 1 });
    w.useScenario('both', 'pass');
    await w.start();
    await w.until(() => w!.runState() === 'done');
    const s = w.db.read.listSessions({ run_id: w.runId, task_id: w.taskId(1) });
    const builder = s.find((x) => x.role === 'builder')!;
    const qa = s.find((x) => x.role === 'qa')!;
    expect(qa.profile_id).not.toBe(builder.profile_id);
  }, T);
});

describe('engine-spec 19 scenario 2: dependency chain', () => {
  it('T2 starts only after T1 merged and T3 after T2; the run branch ends with all three files', async () => {
    w = await createWorld({ tasks: 3, deps: [[2, 1], [3, 2]] });
    w.useScenario('both', 'pass');
    await w.start();
    await w.until(() => w!.runState() === 'done');
    expect(w.events('merge.result').map((e) => e.task_id)).toEqual([w.taskId(1), w.taskId(2), w.taskId(3)]);
    const files = await tree(w);
    for (const n of [1, 2, 3]) expect(files).toContain(`src/${w.taskId(n)}.ts`);
    const started = [1, 2, 3].map((n) => w!.db.read.listSessions({ task_id: w!.taskId(n), role: 'builder' })[0]!.started_at);
    expect(started[0]!).toBeLessThanOrEqual(started[1]!);
    expect(started[1]!).toBeLessThanOrEqual(started[2]!);
  }, T);
});
