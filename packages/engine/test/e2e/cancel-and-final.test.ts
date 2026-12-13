import { describe, it, expect, afterEach } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createWorld, type World } from '../helpers/world';

let w: World | null = null;
afterEach(async () => { w?.release(); await w?.cleanup(); w = null; });
const T = 120000;
const running = (world: World, n: number): boolean => world.db.read.listSessions({ task_id: world.taskId(n), states: ['running'] }).length > 0;

describe('engine-spec 19 scenario 11a: cancel one task while it is building', () => {
  it('the task is cancelled, its session ended as killed_cancel, its worktree removed; the dependent stays blocked', async () => {
    w = await createWorld({ tasks: 2, deps: [[2, 1]] });
    w.writeScenario('slow', [
      { op: 'emit', event: { type: 'init', provider_session_id: 'fake-${SESSION_ID}', model: 'fake-model', cwd: '/fake', permission_mode: 'dontAsk', claude_code_version: 'fake-1' } },
      { op: 'sleep', ms: 60000 },
      { op: 'exit', code: 0 },
    ]);
    w.useScenario('both', 'slow');
    w.hold();
    await w.start();
    await w.until(() => running(w!, 1));
    expect(await w.engine.cancelTask(w.taskId(1))).toEqual({ ok: true });
    expect(w.taskState(1)).toBe('cancelled');
    expect(w.taskState(2)).toBe('blocked');
    const s = w.db.read.listSessions({ task_id: w.taskId(1) })[0]!;
    expect(s.exit_reason).toBe('killed_cancel');
    await w.until(() => !existsSync(w!.rg.worktree(1)));
    w.release();
    await w.until(() => w!.db.read.listSessions({ task_id: w!.taskId(1), states: ['closed'] }).length === 1);
    expect(w.taskState(1)).toBe('cancelled');
  }, T);
});

describe('engine-spec 19 scenario 11b: cancel the whole run', () => {
  it('every task is cancelled, the run is cancelled with finished_at set', async () => {
    w = await createWorld({ tasks: 2 });
    w.writeScenario('slow', [{ op: 'sleep', ms: 60000 }, { op: 'exit', code: 0 }]);
    w.useScenario('both', 'slow');
    w.hold();
    await w.start();
    await w.until(() => running(w!, 1) && running(w!, 2));
    expect(await w.engine.cancelRun(w.runId)).toEqual({ ok: true });
    expect(w.runState()).toBe('cancelled');
    expect([1, 2].map((n) => w!.taskState(n))).toEqual(['cancelled', 'cancelled']);
    expect(w.db.read.getRun(w.runId)!.finished_at).not.toBeNull();
    w.release();
  }, T);
});

describe('engine-spec 19 scenario 14: final check fails, fix round, pull request once', () => {
  it('the second fast-test call fails: a fix task is added, finishes, and exactly one pull request is created', async () => {
    const counter = join((await import('node:os')).tmpdir(), `orch-final-${process.pid}-${Date.now()}.txt`);
    w = await createWorld({ tasks: 1, fastTest: ['sh', '-c', 'echo x >> "$0"; n=$(wc -l < "$0"); [ "$n" -ne 2 ]', counter] });
    w.useScenario('both', 'pass');
    await w.start();
    await w.until(() => w!.runState() === 'done');
    const run = w.db.read.getRun(w.runId)!;
    expect(run.fix_rounds).toBe(1);
    expect(run.pr_url).toBe('https://github.com/o/n/pull/1');
    const tasks = w.db.read.listTasks(w.runId);
    expect(tasks).toHaveLength(2);
    expect(tasks[1]).toMatchObject({ n: 2, phase: 'fix', state: 'merged' });
    expect(w.rg.gh.calls().filter((c) => c[0] === 'pr' && c[1] === 'create')).toHaveLength(1);
    expect((await import('node:fs')).readFileSync(counter, 'utf8').trim().split('\n')).toHaveLength(4);
  }, T);
});
