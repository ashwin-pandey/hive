import { describe, it, expect } from 'vitest';
import { taskDepIds, taskViewOf } from '../../src/routes/task-view-of';
import { createFakeDb } from '../helpers/fake-db';
import { makeTask } from '../helpers/rows';

const deps = [
  { task_id: 'r-4kx9m2.t11', depends_on: 'r-4kx9m2.t10' },
  { task_id: 'r-4kx9m2.t11', depends_on: 'r-4kx9m2.t2' },
  { task_id: 'r-4kx9m2.t3', depends_on: 'r-4kx9m2.t1' },
] as any[];

describe('taskDepIds', () => {
  it('returns the dependency ids of one task sorted by task number (t2 before t10)', () => {
    expect(taskDepIds(deps, 'r-4kx9m2.t11')).toEqual(['r-4kx9m2.t2', 'r-4kx9m2.t10']);
    expect(taskDepIds(deps, 'r-4kx9m2.t3')).toEqual(['r-4kx9m2.t1']);
  });
  it('returns an empty list for a task without dependencies', () => {
    expect(taskDepIds(deps, 'r-4kx9m2.t1')).toEqual([]);
  });
});

describe('taskViewOf', () => {
  it('builds the task view with deps from the database', () => {
    const db = createFakeDb({ tasks: [makeTask({ id: 'r-4kx9m2.t3', n: 3 })], taskDeps: deps });
    const v: any = taskViewOf(db.read, db.state.tasks[0]);
    expect(v.deps).toEqual(['r-4kx9m2.t1']);
    expect(v.contract.checks[0].id).toBe('unit');
    expect('contract_json' in v).toBe(false);
  });
});
