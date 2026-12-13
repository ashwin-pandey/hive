import { describe, expect, it } from 'vitest';
import { createRunRepo } from '../../src/repos/create-run-repo';
import { makeRun, openRaw, seed } from '../helpers/fixtures';

const A = 'r-4kx9m2', B = 'r-4kx9m3', C = 'r-4kx9m4', D = 'r-4kx9m5';

function setup() {
  const raw = openRaw();
  return { raw, repo: createRunRepo(raw) };
}

describe('createRunRepo', () => {
  it('insertRun then getRun round-trips every field, fast_test as an array', () => {
    const { repo } = setup();
    const run = makeRun({ ticket: 'ITT-7', session_budget: 25, fast_test: ['pnpm', 'test'], guidance: 'be brief', pr_url: 'https://x/1', approved_at: 5 });
    repo.insertRun(run);
    expect(repo.getRun(A as never)).toEqual(run);
  });

  it('getRun returns null for an unknown id', () => {
    expect(setup().repo.getRun('r-zzzzzz' as never)).toBeNull();
  });

  it('insertRun throws on a duplicate id and on a run_branch that does not match the id', () => {
    const { repo } = setup();
    repo.insertRun(makeRun());
    expect(() => repo.insertRun(makeRun())).toThrow();
    expect(() => repo.insertRun(makeRun({ id: B as never, run_branch: 'orch/x/run' }))).toThrow();
  });

  it('listRuns filters by states and orders by created_at then id ascending; an empty list gives []', () => {
    const { raw, repo } = setup();
    seed(raw, 'run', makeRun({ id: A as never, state: 'running', created_at: 3000 }));
    seed(raw, 'run', makeRun({ id: B as never, state: 'paused', pause_reason: 'user', created_at: 1000 }));
    seed(raw, 'run', makeRun({ id: C as never, state: 'running', created_at: 1000 }));
    seed(raw, 'run', makeRun({ id: D as never, state: 'done', created_at: 500 }));
    expect(repo.listRuns(['running', 'paused']).map((r) => r.id)).toEqual([B, C, A]);
    expect(repo.listRuns(['done']).map((r) => r.id)).toEqual([D]);
    expect(repo.listRuns([])).toEqual([]);
  });

  it('pageRuns orders created_at descending (ties by id descending), filters by state and reports the total', () => {
    const { raw, repo } = setup();
    seed(raw, 'run', makeRun({ id: A as never, created_at: 1000 }));
    seed(raw, 'run', makeRun({ id: B as never, created_at: 2000, state: 'running' }));
    seed(raw, 'run', makeRun({ id: C as never, created_at: 2000, state: 'running' }));
    seed(raw, 'run', makeRun({ id: D as never, created_at: 3000, state: 'done' }));
    const all = repo.pageRuns({ limit: 2, offset: 0 });
    expect(all.items.map((r) => r.id)).toEqual([D, C]);
    expect([all.total, all.limit, all.offset]).toEqual([4, 2, 0]);
    expect(repo.pageRuns({ limit: 2, offset: 2 }).items.map((r) => r.id)).toEqual([B, A]);
    const running = repo.pageRuns({ limit: 10, offset: 0, state: 'running' });
    expect(running.items.map((r) => r.id)).toEqual([C, B]);
    expect(running.total).toBe(2);
  });

  it('countActiveRuns counts planning, awaiting_approval, running, paused and finishing runs only', () => {
    const { raw, repo } = setup();
    expect(repo.countActiveRuns()).toBe(0);
    const ids = ['r-4kx9m2', 'r-4kx9m3', 'r-4kx9m4', 'r-4kx9m5', 'r-4kx9m6', 'r-4kx9m7', 'r-4kx9m8', 'r-4kx9m9'];
    const states = ['planning', 'awaiting_approval', 'running', 'paused', 'finishing', 'done', 'failed', 'cancelled'] as const;
    states.forEach((state, i) => seed(raw, 'run', makeRun({ id: ids[i] as never, state, pause_reason: state === 'paused' ? 'user' : null })));
    expect(repo.countActiveRuns()).toBe(5);
  });

  it('updateRun applies the patch and returns true when the expected state matches', () => {
    const { raw, repo } = setup();
    seed(raw, 'run', makeRun());
    const ok = repo.updateRun(A as never, 'planning', { state: 'running', approved_at: 2000, updated_at: 2000, fast_test: ['pnpm', 'test'], session_budget: 13 });
    expect(ok).toBe(true);
    const row = repo.getRun(A as never);
    expect(row).toMatchObject({ state: 'running', approved_at: 2000, updated_at: 2000, fast_test: ['pnpm', 'test'], session_budget: 13 });
  });

  it('updateRun returns false and changes nothing when the state differs or the run is missing', () => {
    const { raw, repo } = setup();
    seed(raw, 'run', makeRun({ state: 'running' }));
    expect(repo.updateRun(A as never, 'planning', { state: 'done' })).toBe(false);
    expect(repo.getRun(A as never)?.state).toBe('running');
    expect(repo.updateRun('r-zzzzzz' as never, 'running', { state: 'done' })).toBe(false);
  });

  it('updateRun with an empty patch returns whether the expected state matches', () => {
    const { raw, repo } = setup();
    seed(raw, 'run', makeRun());
    expect(repo.updateRun(A as never, 'planning', {})).toBe(true);
    expect(repo.updateRun(A as never, 'running', {})).toBe(false);
  });

  it('updateRun throws for a column that is not allowed (id) and when a CHECK fails (paused without a pause_reason)', () => {
    const { raw, repo } = setup();
    seed(raw, 'run', makeRun());
    expect(() => repo.updateRun(A as never, 'planning', { id: B } as never)).toThrow('unknown column: id');
    expect(() => repo.updateRun(A as never, 'planning', { state: 'paused' })).toThrow();
    expect(repo.getRun(A as never)?.state).toBe('planning');
  });
});
