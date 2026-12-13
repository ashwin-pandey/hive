import type { SessionId } from '@orch/core/types';
import type { SessionHandle } from '../engine-state';
import type { TestEnv } from './test-env';

/**
 * Builds a SessionHandle from the rows stored in `env.db.tables`.
 * Throws when the session, its run, its profile or the profile's account is missing.
 * A session with a null task_id gets `task: null`.
 */
export function makeHandle(env: TestEnv, sessionId: SessionId, over: Partial<SessionHandle> = {}): SessionHandle {
  const { tables } = env.db;
  const session = tables.sessions.get(sessionId);
  if (!session) throw new Error('missing session');

  const task = session.task_id === null ? null : (tables.tasks.get(session.task_id) ?? null);

  const run = tables.runs.get(session.run_id);
  if (!run) throw new Error('missing row');

  const profile = tables.profiles.get(session.profile_id);
  if (!profile) throw new Error('missing row');

  const account = tables.accounts.get(profile.account_id);
  if (!account) throw new Error('missing row');

  return {
    session,
    task,
    run,
    profile,
    account,
    kind: session.role,
    was_merge_conflict: false,
    ...over,
  };
}
