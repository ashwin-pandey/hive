import type { EffectCtx } from '../effect-types';

/**
 * Effect `pause_run_if_setting` (TX): when the pause_run_on_limit setting is on and the task's run is running,
 * fires run event `limit_hit` (expected 'running') and adopts its POST closures. Otherwise does nothing.
 */
export function pauseRunIfSetting(ec: EffectCtx): void {
  const task = ec.task;
  if (task === null) throw new Error('task missing');
  if (!ec.t.getSettings().pause_run_on_limit) return;
  if (ec.t.getRun(task.run_id)?.state !== 'running') return;

  const r = ec.apply.run(task.run_id, 'limit_hit', { expected_from: 'running' });
  if (r.applied) ec.post.push(...r.post);
}
