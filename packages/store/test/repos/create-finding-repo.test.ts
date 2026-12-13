import { describe, expect, it } from 'vitest';
import { createFindingRepo } from '../../src/repos/create-finding-repo';
import { makeAccount, makeProfile, makeRun, makeSession, makeTask, openRaw, seed } from '../helpers/fixtures';

const T1 = 'r-4kx9m2.t1' as never;

function row(over: Record<string, unknown> = {}) {
  return { run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', session_id: 's_abcd2345', severity: 'low', file: 'src/a.ts', line: 3, reason: 'r', created_at: 1000, ...over } as never;
}

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'task', makeTask(1));
  seed(raw, 'task', makeTask(2));
  seed(raw, 'account', makeAccount());
  seed(raw, 'profile', makeProfile());
  seed(raw, 'session', makeSession());
  return { raw, repo: createFindingRepo(raw) };
}

describe('createFindingRepo', () => {
  it('insertFinding returns ids 1, 2, ...', () => {
    const { repo } = setup();
    expect(repo.insertFinding(row())).toBe(1);
    expect(repo.insertFinding(row({ reason: 'again' }))).toBe(2);
  });

  it('listFindings returns the findings of one task by id ascending with all fields (file and line may be null)', () => {
    const { repo } = setup();
    repo.insertFinding(row({ severity: 'high', file: null, line: null, reason: 'no tests' }));
    repo.insertFinding(row({ task_id: 'r-4kx9m2.t2' }));
    repo.insertFinding(row({ severity: 'info', reason: 'nit' }));
    expect(repo.listFindings(T1)).toEqual([
      { id: 1, run_id: 'r-4kx9m2', task_id: T1, session_id: 's_abcd2345', severity: 'high', file: null, line: null, reason: 'no tests', created_at: 1000 },
      { id: 3, run_id: 'r-4kx9m2', task_id: T1, session_id: 's_abcd2345', severity: 'info', file: 'src/a.ts', line: 3, reason: 'nit', created_at: 1000 },
    ]);
    expect(repo.listFindings('r-4kx9m2.t9' as never)).toEqual([]);
  });

  it('pageFindings pages by id ascending with the total', () => {
    const { repo } = setup();
    for (let i = 0; i < 4; i++) repo.insertFinding(row({ reason: 'r' + i }));
    const p = repo.pageFindings(T1, { limit: 3, offset: 2 });
    expect(p.items.map((f) => f.id)).toEqual([3, 4]);
    expect([p.total, p.limit, p.offset]).toEqual([4, 3, 2]);
  });

  it('throws for an unknown severity and for an unknown session', () => {
    const { repo } = setup();
    expect(() => repo.insertFinding(row({ severity: 'critical' }))).toThrow();
    expect(() => repo.insertFinding(row({ session_id: 's_zzzzzzzz' }))).toThrow();
  });
});
