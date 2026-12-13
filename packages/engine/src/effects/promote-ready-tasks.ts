import type { EffectCtx } from '../effect-types';

/**
 * Run-machine effect `promote_ready_tasks` (TX). Every blocked task whose dependencies are all
 * `merged` or `skipped` (no dependencies counts as satisfied) receives `deps_met`.
 */
export function promoteReadyTasks(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) throw new Error('run missing');
  const deps = ec.t.listTaskDeps(run.id);
  const tasks = ec.t.listTasks(run.id);
  const byId = new Map(tasks.map((task) => [task.id, task] as const));

  for (const task of tasks) {
    if (task.state !== 'blocked') continue;
    const satisfied = deps
      .filter((d) => d.task_id === task.id)
      .every((d) => {
        const dep = byId.get(d.depends_on);
        return dep !== undefined && (dep.state === 'merged' || dep.state === 'skipped');
      });
    if (!satisfied) continue;
    const r = ec.apply.task(task.id, 'deps_met', { expected_from: 'blocked' });
    if (r.applied) ec.post.push(...r.post);
  }
}
