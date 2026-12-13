import type { EffectCtx } from '../effect-types';
import type { SessionId } from '@orch/core/types';

/** Stores the check results of the event and one `check.recorded` event per row, tied to the latest builder session. */
export function recordCheckResults(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) throw new Error('recordCheckResults needs ec.task');
  const checks = ec.params.checks ?? [];
  if (checks.length === 0) return;

  const builders = ec.t.listSessions({ task_id: task.id, role: 'builder' });
  const last = builders[builders.length - 1];
  const session_id: SessionId | null = last ? last.id : null;

  for (const c of checks) {
    const id = ec.t.insertCheckResult({
      run_id: task.run_id,
      task_id: task.id,
      session_id,
      attempt: task.attempt,
      kind: c.kind,
      check_id: c.check_id,
      label: c.label,
      status: c.status,
      exit_code: c.exit_code,
      duration_ms: c.duration_ms,
      output_tail: c.output_tail,
      created_at: ec.now,
    });
    ec.t.insertEvent({
      run_id: task.run_id,
      task_id: task.id,
      session_id,
      ts: ec.now,
      kind: 'check.recorded',
      payload: {
        check_result_id: id,
        kind: c.kind,
        check_id: c.check_id,
        label: c.label,
        status: c.status,
        attempt: task.attempt,
        exit_code: c.exit_code,
        duration_ms: c.duration_ms,
      },
    });
  }
}
