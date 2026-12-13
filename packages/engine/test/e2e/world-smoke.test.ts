import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createWorld, type World } from '../helpers/world';

let w: World | null = null;
afterEach(async () => { await w?.cleanup(); w = null; });

describe('createWorld (end-to-end test harness)', () => {
  it('seeds a running run with the requested tasks, two fake accounts, two profiles and a bare origin', async () => {
    w = await createWorld({ tasks: 3, deps: [[2, 1], [3, 2]] });
    const run = w.db.read.getRun(w.runId)!;
    expect(run).toMatchObject({ state: 'running', repo: 'o/n', base_branch: 'main', session_budget: 19 });
    expect(w.db.read.listTasks(w.runId).map((t) => [t.n, t.state])).toEqual([[1, 'ready'], [2, 'blocked'], [3, 'blocked']]);
    expect(w.db.read.listTaskDeps(w.runId).map((d) => [d.task_id, d.depends_on])).toEqual([[w.taskId(2), w.taskId(1)], [w.taskId(3), w.taskId(2)]]);
    const profiles = w.db.read.listProfiles();
    expect(profiles.map((p) => [p.id, p.model, p.max_parallel])).toEqual([[w.profileIds.pf_a, 'haiku', 2], [w.profileIds.pf_b, 'sonnet', 1]]);
    expect(w.db.read.listAccounts().map((a) => [a.id, a.provider, a.state])).toEqual([[w.accountIds.a1, 'fake', 'connected'], [w.accountIds.a2, 'fake', 'connected']]);
    expect(await w.rg.origin.sha()).toMatch(/^[0-9a-f]{40}$/);
  });

  it('writeScenario and useScenario write the jsonl file and each account scenario.txt', async () => {
    w = await createWorld();
    w.writeScenario('mine', [{ op: 'exit', code: 0 }]);
    expect(readFileSync(join(w.scenariosDir, 'mine.jsonl'), 'utf8')).toBe('{"op":"exit","code":0}\n');
    w.useScenario('both', 'pass');
    for (const id of [w.accountIds.a1, w.accountIds.a2]) {
      const dir = w.db.read.getAccount(id)!.config_dir;
      expect(readFileSync(join(dir, 'scenario.txt'), 'utf8').trim()).toBe('pass');
    }
    w.useScenario('a2', 'crash');
    expect(readFileSync(join(w.db.read.getAccount(w.accountIds.a2)!.config_dir, 'scenario.txt'), 'utf8').trim()).toBe('crash');
    for (const n of ['pass', 'qa_fail', 'success', 'crash', 'limit_hit_reset']) expect(existsSync(join(w.scenariosDir, n + '.jsonl'))).toBe(true);
  });

  it('start() reconciles and arms a tick; step() advances the manual clock by 1000 ms and fires it', async () => {
    w = await createWorld({ tasks: 1 });
    const t0 = w.clock.now();
    await w.start();
    await w.step();
    expect(w.clock.now()).toBe(t0 + 1000);
    expect(existsSync(join(w.rg.home, 'service.lock'))).toBe(true);
    await w.stop();
    expect(existsSync(join(w.rg.home, 'service.lock'))).toBe(false);
  });

  it('until() returns when the predicate holds and throws a message with the run and task states when it never does', async () => {
    w = await createWorld({ tasks: 1 });
    await w.until(() => true);
    await expect(w.until(() => false, 3)).rejects.toThrow(/until: gave up after 3 steps; run=running tasks=\[/);
  });

  it('hold() makes fake sleeps wait until release()', async () => {
    w = await createWorld();
    w.hold();
    let done = false;
    const p = w.sleepForTest(5).then(() => { done = true; });
    await new Promise((r) => setTimeout(r, 50));
    expect(done).toBe(false);
    w.release();
    await p;
    expect(done).toBe(true);
  });
});
