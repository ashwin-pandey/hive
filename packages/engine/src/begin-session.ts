import type { ProfileId, Run, Session, Task } from '@orch/core/types';
import type { Role } from '@orch/core/enums';
import type { PromptKind } from '@orch/core/ports';
import type { EngineCtx, SessionHandle } from './engine-state';
import { makeNestedApply } from './make-nested-apply';
import { applyTaskIn } from './apply-task-in';
import { EFFECT_REGISTRY } from './effects/effect-registry';
import { insertSessionOfRole } from './effects/insert-session-row';

export interface BeginArgs { task: Task | null; run: Run; role: Role; profile_id: ProfileId; kind?: PromptKind }

export function beginSession(ctx: EngineCtx, a: BeginArgs): SessionHandle | null {
  const { db, clock, log } = ctx.deps;
  const handle = db.tx((t): SessionHandle | null => {
    const profile = t.getProfile(a.profile_id);
    if (!profile) return null;
    const account = t.getAccount(profile.account_id);
    if (!account) return null;
    const kind: PromptKind = a.role === 'planner' ? (a.kind ?? 'planner') : a.role === 'builder' ? 'builder' : 'qa';
    let task: Task | null = null;
    let wasMergeConflict = false;
    let session: Session;

    if (a.role === 'builder') {
      if (a.task === null) return null;
      const found = t.getTask(a.task.id);
      if (!found) return null;
      task = { ...found };
      wasMergeConflict = task.wait_reason === 'merge_conflict';
      const nested = makeNestedApply(t, ctx, EFFECT_REGISTRY);
      const r = applyTaskIn({ t, ctx, reg: EFFECT_REGISTRY, nested }, task.id, 'dispatch_build', {
        expected_from: 'ready',
        params: { can_dispatch: true, profile_id: a.profile_id },
      });
      if (!r.applied) return null;
      t.updateTask(task.id, 'building', { guidance: null });
      const list = t.listSessions({ task_id: task.id, role: 'builder' });
      const last = list[list.length - 1];
      if (!last) throw new Error('builder session missing');
      session = t.getSession(last.id) ?? last;
    } else if (a.role === 'qa') {
      if (a.task === null) return null;
      const found = t.getTask(a.task.id);
      if (!found || found.state !== 'qa') return null;
      task = { ...found };
      const now = clock.now();
      if (task.wait_reason !== null) {
        t.updateTask(task.id, 'qa', { wait_reason: null, wait_until: null, updated_at: now });
        t.insertEvent({
          run_id: task.run_id,
          task_id: task.id,
          session_id: null,
          ts: now,
          kind: 'task.wait_changed',
          payload: { wait_reason: null, wait_until: null },
        });
      }
      session = insertSessionOfRole(t, ctx, {
        run_id: a.run.id, task_id: task.id, profile_id: a.profile_id, role: 'qa', attempt: task.attempt, now,
      });
    } else {
      session = insertSessionOfRole(t, ctx, {
        run_id: a.run.id, task_id: null, profile_id: a.profile_id, role: 'planner', attempt: 0, now: clock.now(),
      });
    }
    return { session, task, run: a.run, profile, account, kind, was_merge_conflict: wasMergeConflict };
  });
  if (handle === null) return null;
  log.info('session.begin', {
    session: handle.session.id,
    role: a.role,
    task: handle.task ? handle.task.id : null,
    profile: handle.profile.id,
    model: handle.profile.model,
  });
  return handle;
}
