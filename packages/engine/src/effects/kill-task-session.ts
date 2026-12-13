import type { EffectCtx } from '../effect-types';

const SESSION_EVENT: Record<string, string> = {
  cancel: 'kill_cancel',
  skip: 'kill_skip',
  run_cancel: 'kill_run_cancel',
};

export function killTaskSession(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;
  const event = SESSION_EVENT[ec.event];
  if (!event) return;
  const s = ec.t.listSessions({ task_id: task.id, states: ['starting', 'running'] })[0];
  if (!s) return;
  const r = ec.apply.session(s.id, event, { expected_from: s.state });
  if (r.applied) ec.post.push(...r.post);
}
