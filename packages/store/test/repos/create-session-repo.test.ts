import { describe, expect, it } from 'vitest';
import { createSessionRepo } from '../../src/repos/create-session-repo';
import { makeAccount, makeProfile, makeRun, makeSession, makeTask, openRaw, seed } from '../helpers/fixtures';

const S = (c: string) => `s_abcd234${c}` as never;
const ended = { state: 'ended', outcome: 'done', ended_at: 5000 } as const;

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'task', makeTask(1));
  seed(raw, 'task', makeTask(2));
  seed(raw, 'account', makeAccount());
  seed(raw, 'profile', makeProfile());
  return { raw, repo: createSessionRepo(raw) };
}

function fill(raw: ReturnType<typeof openRaw>) {
  seed(raw, 'session', makeSession({ id: S('5'), started_at: 3000 }));
  seed(raw, 'session', makeSession({ id: S('6'), started_at: 1000, ...ended }));
  seed(raw, 'session', makeSession({ id: S('7'), task_id: 'r-4kx9m2.t2' as never, role: 'qa', started_at: 1000 }));
  seed(raw, 'session', makeSession({ id: S('8'), task_id: null, role: 'planner', started_at: 500, ...ended }));
}

describe('createSessionRepo', () => {
  it('insertSession then getSession round-trips every field', () => {
    const { repo } = setup();
    const s = makeSession({ pid: 4242, provider_session_id: 'abc', model_used: 'claude-haiku', log_path: '/l/s.jsonl', tokens_in: 10, tokens_out: 20, attempt: 2 });
    repo.insertSession(s);
    expect(repo.getSession('s_abcd2345' as never)).toEqual(s);
    expect(repo.getSession(S('9'))).toBeNull();
  });

  it('insertSession throws for a planner with a task, an ended session without an outcome, and a duplicate id', () => {
    const { repo } = setup();
    expect(() => repo.insertSession(makeSession({ role: 'planner' }))).toThrow();
    expect(() => repo.insertSession(makeSession({ state: 'ended', ended_at: 5 }))).toThrow();
    repo.insertSession(makeSession());
    expect(() => repo.insertSession(makeSession())).toThrow();
  });

  it('listSessions without a filter returns all by started_at then id ascending', () => {
    const { raw, repo } = setup();
    fill(raw);
    expect(repo.listSessions({}).map((s) => s.id)).toEqual([S('8'), S('6'), S('7'), S('5')]);
  });

  it('listSessions filters by run_id, task_id, states and role, alone or together', () => {
    const { raw, repo } = setup();
    fill(raw);
    expect(repo.listSessions({ run_id: 'r-4kx9m2' as never }).length).toBe(4);
    expect(repo.listSessions({ run_id: 'r-4kx9m3' as never })).toEqual([]);
    expect(repo.listSessions({ task_id: 'r-4kx9m2.t2' as never }).map((s) => s.id)).toEqual([S('7')]);
    expect(repo.listSessions({ states: ['ended'] }).map((s) => s.id)).toEqual([S('8'), S('6')]);
    expect(repo.listSessions({ states: ['starting', 'running'] }).map((s) => s.id)).toEqual([S('7'), S('5')]);
    expect(repo.listSessions({ role: 'qa' }).map((s) => s.id)).toEqual([S('7')]);
    expect(repo.listSessions({ states: ['running'], role: 'builder', task_id: 'r-4kx9m2.t1' as never }).map((s) => s.id)).toEqual([S('5')]);
    expect(repo.listSessions({ states: [] })).toEqual([]);
  });

  it('pageSessions orders by started_at then id descending, optionally by task, with the total', () => {
    const { raw, repo } = setup();
    fill(raw);
    const p = repo.pageSessions('r-4kx9m2' as never, { limit: 2, offset: 0 });
    expect(p.items.map((s) => s.id)).toEqual([S('5'), S('7')]);
    expect([p.total, p.limit, p.offset]).toEqual([4, 2, 0]);
    const t1 = repo.pageSessions('r-4kx9m2' as never, { limit: 10, offset: 0, task_id: 'r-4kx9m2.t1' as never });
    expect(t1.items.map((s) => s.id)).toEqual([S('5'), S('6')]);
    expect(t1.total).toBe(2);
  });

  it('updateSession applies the patch and returns true when the expected state matches', () => {
    const { repo } = setup();
    repo.insertSession(makeSession());
    const ok = repo.updateSession('s_abcd2345' as never, 'running', { state: 'ended', outcome: 'limit_hit', exit_reason: 'exited', ended_at: 9000, tokens_in: 5, tokens_out: 6 });
    expect(ok).toBe(true);
    expect(repo.getSession('s_abcd2345' as never)).toMatchObject({ state: 'ended', outcome: 'limit_hit', exit_reason: 'exited', ended_at: 9000, tokens_in: 5, tokens_out: 6 });
  });

  it('updateSession returns false when the state differs or the session is missing; empty patch checks the state', () => {
    const { repo } = setup();
    repo.insertSession(makeSession());
    expect(repo.updateSession('s_abcd2345' as never, 'starting', { pid: 1 })).toBe(false);
    expect(repo.getSession('s_abcd2345' as never)?.pid).toBeNull();
    expect(repo.updateSession(S('9'), 'running', { pid: 1 })).toBe(false);
    expect(repo.updateSession('s_abcd2345' as never, 'running', {})).toBe(true);
    expect(repo.updateSession('s_abcd2345' as never, 'ended', {})).toBe(false);
  });

  it('updateSession throws when a CHECK fails (ended without an outcome) or a column is not allowed (run_id)', () => {
    const { repo } = setup();
    repo.insertSession(makeSession());
    expect(() => repo.updateSession('s_abcd2345' as never, 'running', { state: 'ended' })).toThrow();
    expect(() => repo.updateSession('s_abcd2345' as never, 'running', { run_id: 'r-4kx9m3' } as never)).toThrow('unknown column: run_id');
  });
});
