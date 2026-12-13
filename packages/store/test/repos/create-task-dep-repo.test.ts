import { describe, expect, it } from 'vitest';
import { createTaskDepRepo } from '../../src/repos/create-task-dep-repo';
import { makeRun, makeTask, openRaw, seed } from '../helpers/fixtures';

const T = (n: number, run = 'r-4kx9m2') => `${run}.t${n}` as never;

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'run', makeRun({ id: 'r-4kx9m3' as never }));
  for (const n of [1, 2, 10]) seed(raw, 'task', makeTask(n));
  seed(raw, 'task', makeTask(1, { run_id: 'r-4kx9m3' as never }));
  seed(raw, 'task', makeTask(2, { run_id: 'r-4kx9m3' as never }));
  return { raw, repo: createTaskDepRepo(raw) };
}

describe('createTaskDepRepo', () => {
  it('listTaskDeps returns [] for a run without dependencies', () => {
    expect(setup().repo.listTaskDeps('r-4kx9m2' as never)).toEqual([]);
  });

  it('listTaskDeps orders by the task n then the depends_on n, numerically, and only for the run', () => {
    const { repo } = setup();
    repo.insertTaskDeps([
      { task_id: T(10), depends_on: T(2) },
      { task_id: T(10), depends_on: T(1) },
      { task_id: T(2), depends_on: T(1) },
      { task_id: T(2, 'r-4kx9m3'), depends_on: T(1, 'r-4kx9m3') },
    ]);
    expect(repo.listTaskDeps('r-4kx9m2' as never)).toEqual([
      { task_id: T(2), depends_on: T(1) },
      { task_id: T(10), depends_on: T(1) },
      { task_id: T(10), depends_on: T(2) },
    ]);
    expect(repo.listTaskDeps('r-4kx9m3' as never)).toEqual([{ task_id: T(2, 'r-4kx9m3'), depends_on: T(1, 'r-4kx9m3') }]);
  });

  it('insertTaskDeps with an empty array does nothing', () => {
    const { repo } = setup();
    repo.insertTaskDeps([]);
    expect(repo.listTaskDeps('r-4kx9m2' as never)).toEqual([]);
  });

  it('insertTaskDeps throws for a self dependency, a duplicate pair and a missing task', () => {
    const { repo } = setup();
    expect(() => repo.insertTaskDeps([{ task_id: T(1), depends_on: T(1) }])).toThrow();
    repo.insertTaskDeps([{ task_id: T(2), depends_on: T(1) }]);
    expect(() => repo.insertTaskDeps([{ task_id: T(2), depends_on: T(1) }])).toThrow();
    expect(() => repo.insertTaskDeps([{ task_id: T(2), depends_on: T(77) }])).toThrow();
  });

  it('insertTaskDeps is all or nothing', () => {
    const { repo } = setup();
    expect(() => repo.insertTaskDeps([{ task_id: T(2), depends_on: T(1) }, { task_id: T(1), depends_on: T(1) }])).toThrow();
    expect(repo.listTaskDeps('r-4kx9m2' as never)).toEqual([]);
  });
});
