import { describe, expect, it } from 'vitest';
import { createCheckResultRepo } from '../../src/repos/create-check-result-repo';
import { makeRun, makeTask, openRaw, seed } from '../helpers/fixtures';

const T1 = 'r-4kx9m2.t1' as never;

function row(over: Record<string, unknown> = {}) {
  return {
    run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', session_id: null, attempt: 0, kind: 'scope', check_id: 'scope', label: 'Scope',
    status: 'pass', exit_code: null, duration_ms: 12, output_tail: '', created_at: 1000, ...over,
  } as never;
}

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'task', makeTask(1));
  seed(raw, 'task', makeTask(2));
  return { raw, repo: createCheckResultRepo(raw) };
}

describe('createCheckResultRepo', () => {
  it('insertCheckResult returns the new row id, starting at 1 and increasing', () => {
    const { repo } = setup();
    expect(repo.insertCheckResult(row())).toBe(1);
    expect(repo.insertCheckResult(row({ check_id: 'b' }))).toBe(2);
  });

  it('listChecks returns the rows of one task and attempt by id ascending, with all fields', () => {
    const { repo } = setup();
    repo.insertCheckResult(row({ attempt: 1, check_id: 'a' }));
    repo.insertCheckResult(row({ attempt: 0, check_id: 'b', kind: 'contract', status: 'fail', exit_code: 1, output_tail: 'boom' }));
    repo.insertCheckResult(row({ attempt: 0, check_id: 'c', task_id: 'r-4kx9m2.t2' }));
    repo.insertCheckResult(row({ attempt: 0, check_id: 'd', kind: 'fast_test', status: 'timeout', exit_code: null }));
    expect(repo.listChecks(T1, 0)).toEqual([
      { id: 2, run_id: 'r-4kx9m2', task_id: T1, session_id: null, attempt: 0, kind: 'contract', check_id: 'b', label: 'Scope', status: 'fail', exit_code: 1, duration_ms: 12, output_tail: 'boom', created_at: 1000 },
      { id: 4, run_id: 'r-4kx9m2', task_id: T1, session_id: null, attempt: 0, kind: 'fast_test', check_id: 'd', label: 'Scope', status: 'timeout', exit_code: null, duration_ms: 12, output_tail: '', created_at: 1000 },
    ]);
    expect(repo.listChecks(T1, 7)).toEqual([]);
  });

  it('pageChecks pages all attempts of the task by id ascending with the total', () => {
    const { repo } = setup();
    for (let i = 0; i < 5; i++) repo.insertCheckResult(row({ attempt: i % 2, check_id: 'c' + i }));
    repo.insertCheckResult(row({ task_id: 'r-4kx9m2.t2' }));
    const p = repo.pageChecks(T1, { limit: 2, offset: 1 });
    expect(p.items.map((c) => c.id)).toEqual([2, 3]);
    expect([p.total, p.limit, p.offset]).toEqual([5, 2, 1]);
  });

  it('accepts a run-level check with task_id null and does not list it for any task', () => {
    const { repo } = setup();
    expect(repo.insertCheckResult(row({ task_id: null, kind: 'final', check_id: 'final' }))).toBe(1);
    expect(repo.listChecks(T1, 0)).toEqual([]);
  });

  it('throws for an unknown status and for an unknown run', () => {
    const { repo } = setup();
    expect(() => repo.insertCheckResult(row({ status: 'maybe' }))).toThrow();
    expect(() => repo.insertCheckResult(row({ run_id: 'r-zzzzzz', task_id: null }))).toThrow();
  });
});
