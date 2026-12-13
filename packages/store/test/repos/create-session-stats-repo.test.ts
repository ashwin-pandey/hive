import { describe, expect, it } from 'vitest';
import { createSessionStatsRepo } from '../../src/repos/create-session-stats-repo';
import { makeAccount, makeProfile, makeRun, makeSession, makeTask, openRaw, seed } from '../helpers/fixtures';

const S = (c: string) => `s_abcd234${c}` as never;
const end = (exit_reason: string) => ({ state: 'ended', outcome: 'failed', exit_reason, ended_at: 9000 }) as never;

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'run', makeRun({ id: 'r-4kx9m3' as never }));
  seed(raw, 'task', makeTask(1));
  seed(raw, 'task', makeTask(1, { run_id: 'r-4kx9m3' as never }));
  seed(raw, 'account', makeAccount());
  seed(raw, 'profile', makeProfile());
  return { raw, repo: createSessionStatsRepo(raw) };
}

describe('createSessionStatsRepo', () => {
  it('sessionsUsed is 0 for a run without sessions', () => {
    expect(setup().repo.sessionsUsed('r-4kx9m2' as never)).toBe(0);
  });

  it('sessionsUsed counts builder and qa sessions that are not spawn_failed, whatever their outcome', () => {
    const { raw, repo } = setup();
    seed(raw, 'session', makeSession({ id: S('5') }));                                              // running builder: counts
    seed(raw, 'session', makeSession({ id: S('6'), role: 'qa', ...end('exited') }));                // qa ended: counts
    seed(raw, 'session', makeSession({ id: S('7'), ...end('timeout') }));                           // timeout: counts
    seed(raw, 'session', makeSession({ id: S('8'), ...end('spawn_failed') }));                      // spawn_failed: no
    seed(raw, 'session', makeSession({ id: S('9'), task_id: null, role: 'planner' }));              // planner: no
    seed(raw, 'session', makeSession({ id: 's_abcd234a', run_id: 'r-4kx9m3' as never, task_id: 'r-4kx9m3.t1' as never })); // other run: no
    expect(repo.sessionsUsed('r-4kx9m2' as never)).toBe(3);
    expect(repo.sessionsUsed('r-4kx9m3' as never)).toBe(1);
  });

  it('listSessionsForScheduling returns [] without sessions', () => {
    expect(setup().repo.listSessionsForScheduling()).toEqual([]);
  });

  it('listSessionsForScheduling returns only profile_id, state, started_at and exit_reason for all runs, by started_at then id', () => {
    const { raw, repo } = setup();
    seed(raw, 'session', makeSession({ id: S('5'), started_at: 3000 }));
    seed(raw, 'session', makeSession({ id: S('6'), run_id: 'r-4kx9m3' as never, task_id: 'r-4kx9m3.t1' as never, started_at: 1000, ...end('spawn_failed') }));
    seed(raw, 'session', makeSession({ id: S('7'), task_id: null, role: 'planner', started_at: 1000 }));
    expect(repo.listSessionsForScheduling()).toEqual([
      { profile_id: 'pf_abc123', state: 'ended', started_at: 1000, exit_reason: 'spawn_failed' },
      { profile_id: 'pf_abc123', state: 'running', started_at: 1000, exit_reason: null },
      { profile_id: 'pf_abc123', state: 'running', started_at: 3000, exit_reason: null },
    ]);
  });
});
