import { describe, expect, it } from 'vitest';
import { createTaskRepo } from '../../src/repos/create-task-repo';
import { makeRun, makeTask, openRaw, seed } from '../helpers/fixtures';

const T = (n: number) => `r-4kx9m2.t${n}` as never;

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'run', makeRun({ id: 'r-4kx9m3' as never }));
  return { raw, repo: createTaskRepo(raw) };
}

describe('createTaskRepo', () => {
  it('insertTasks then getTask round-trips; contract_json stays a string', () => {
    const { repo } = setup();
    const t1 = makeTask(1, { contract_json: '{"allow_empty":false}', phase: 'core', description: 'do it', branch: 'orch/r-4kx9m2/t1' });
    repo.insertTasks([t1, makeTask(2)]);
    expect(repo.getTask(T(1))).toEqual(t1);
    expect(repo.getTask(T(9))).toBeNull();
  });

  it('listTasks returns the run tasks by n ascending (t10 after t2) and only that run', () => {
    const { repo } = setup();
    repo.insertTasks([makeTask(10), makeTask(2), makeTask(1), makeTask(1, { run_id: 'r-4kx9m3' as never })]);
    expect(repo.listTasks('r-4kx9m2' as never).map((t) => t.n)).toEqual([1, 2, 10]);
    expect(repo.listTasks('r-4kx9m3' as never).map((t) => t.id)).toEqual(['r-4kx9m3.t1']);
  });

  it('pageTasks pages by n ascending with the run total', () => {
    const { repo } = setup();
    repo.insertTasks([1, 2, 3, 4, 5].map((n) => makeTask(n)));
    const p = repo.pageTasks('r-4kx9m2' as never, { limit: 2, offset: 2 });
    expect(p.items.map((t) => t.n)).toEqual([3, 4]);
    expect([p.total, p.limit, p.offset]).toEqual([5, 2, 2]);
  });

  it('taskCounts has every state, zero-filled', () => {
    const { repo } = setup();
    repo.insertTasks([
      makeTask(1, { state: 'merged' }), makeTask(2, { state: 'merged' }), makeTask(3),
      makeTask(4, { state: 'needs_you', needs_reason: 'blocked' }), makeTask(1, { run_id: 'r-4kx9m3' as never }),
    ]);
    expect(repo.taskCounts('r-4kx9m2' as never)).toEqual({
      blocked: 0, ready: 1, building: 0, checking: 0, qa: 0, merging: 0, merged: 2, needs_you: 1, skipped: 0, cancelled: 0,
    });
    expect(Object.keys(repo.taskCounts('r-zzzzzz' as never))).toHaveLength(10);
  });

  it('insertTasks is all or nothing: a bad row inserts none', () => {
    const { repo } = setup();
    expect(() => repo.insertTasks([makeTask(1), makeTask(2, { state: 'nope' as never })])).toThrow();
    expect(repo.listTasks('r-4kx9m2' as never)).toEqual([]);
    expect(() => repo.insertTasks([makeTask(1), makeTask(1)])).toThrow();
    expect(repo.listTasks('r-4kx9m2' as never)).toEqual([]);
  });

  it('updateTask applies the patch when the expected state matches and returns true', () => {
    const { repo } = setup();
    repo.insertTasks([makeTask(1)]);
    const ok = repo.updateTask(T(1), 'ready', { state: 'building', attempt: 1, branch: 'orch/r-4kx9m2/t1', updated_at: 2000, wait_reason: null });
    expect(ok).toBe(true);
    expect(repo.getTask(T(1))).toMatchObject({ state: 'building', attempt: 1, branch: 'orch/r-4kx9m2/t1', updated_at: 2000 });
  });

  it('updateTask returns false and changes nothing when the expected state differs or the task is missing', () => {
    const { repo } = setup();
    repo.insertTasks([makeTask(1)]);
    expect(repo.updateTask(T(1), 'building', { state: 'checking', attempt: 5 })).toBe(false);
    expect(repo.getTask(T(1))).toMatchObject({ state: 'ready', attempt: 0 });
    expect(repo.updateTask(T(9), 'ready', { state: 'building' })).toBe(false);
  });

  it('updateTask with an empty patch returns whether the expected state matches', () => {
    const { repo } = setup();
    repo.insertTasks([makeTask(1)]);
    expect(repo.updateTask(T(1), 'ready', {})).toBe(true);
    expect(repo.updateTask(T(1), 'merged', {})).toBe(false);
  });

  it('updateTask throws for a column that is not allowed (run_id) and when a CHECK fails (needs_you without needs_reason)', () => {
    const { repo } = setup();
    repo.insertTasks([makeTask(1)]);
    expect(() => repo.updateTask(T(1), 'ready', { run_id: 'r-4kx9m3' } as never)).toThrow('unknown column: run_id');
    expect(() => repo.updateTask(T(1), 'ready', { state: 'needs_you' })).toThrow();
    expect(repo.updateTask(T(1), 'ready', { state: 'needs_you', needs_reason: 'attempts_exhausted' })).toBe(true);
  });
});
