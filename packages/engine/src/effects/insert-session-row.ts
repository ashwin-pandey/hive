import type { Tx } from '@orch/core/ports';
import type { EpochMs, ProfileId, RunId, Session, SessionId, TaskId } from '@orch/core/types';
import type { Role } from '@orch/core/enums';
import { generateId } from '@orch/core/scheduler/generate-id';
import type { EffectCtx } from '../effect-types';
import type { EngineCtx } from '../engine-state';

export interface NewSessionArgs {
  run_id: RunId;
  task_id: TaskId | null;
  profile_id: ProfileId;
  role: Role;
  attempt: number;
  now: EpochMs;
}

export function insertSessionOfRole(t: Tx, ctx: EngineCtx, a: NewSessionArgs): Session {
  const id = generateId('s_', 8, ctx.deps.rng) as SessionId;
  const row: Session = {
    id,
    run_id: a.run_id,
    task_id: a.task_id,
    profile_id: a.profile_id,
    role: a.role,
    state: 'starting',
    outcome: null,
    exit_reason: null,
    result_status: null,
    verdict: null,
    attempt: a.attempt,
    pid: null,
    provider_session_id: null,
    model_used: null,
    log_path: ctx.deps.paths.sessionLog(a.run_id, id),
    started_at: a.now,
    ended_at: null,
    tokens_in: 0,
    tokens_out: 0,
  };
  t.insertSession(row);
  t.insertEvent({
    run_id: a.run_id,
    task_id: a.task_id,
    session_id: id,
    ts: a.now,
    kind: 'session.state_changed',
    payload: { from: null, to: 'starting', outcome: null, exit_reason: null, role: a.role, profile_id: a.profile_id },
  });
  return row;
}

export function insertSessionRow(ec: EffectCtx): void {
  const profileId = ec.params.profile_id;
  if (profileId === undefined) throw new Error('profile_id missing');
  const task = ec.task;
  if (task === null) throw new Error('task missing');
  insertSessionOfRole(ec.t, ec.ctx, {
    run_id: task.run_id,
    task_id: task.id,
    profile_id: profileId,
    role: 'builder',
    attempt: task.attempt,
    now: ec.now,
  });
}
