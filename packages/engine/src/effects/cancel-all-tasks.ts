import type { EffectCtx } from '../effect-types';

export function cancelAllTasks(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) return;
  for (const task of ec.t.listTasks(run.id)) {
    if (task.state === 'merged' || task.state === 'skipped' || task.state === 'cancelled') continue;
    const r = ec.apply.task(task.id, 'run_cancel', { expected_from: task.state });
    if (r.applied) ec.post.push(...r.post);
  }
}
