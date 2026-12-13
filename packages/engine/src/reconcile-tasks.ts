import { RunState } from '@orch/core/enums';
import type { Task } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { applyLater } from './apply-later';

async function cleanup(ctx: EngineCtx, task: Task, n: 12 | 13): Promise<void> {
  const { fs, git, paths, log } = ctx.deps;
  try {
    if (!(await fs.exists(paths.taskWorktree(task.id)))) return;
    log.info('reconcile.step', { n, task: task.id, session: null, action: 'cleanup' });
    await git.removeWorktree(task.id);
    if (n === 12) await git.deleteTaskBranch(task.id);
  } catch (error) {
    log.error('job.error', { job: 'reconcile:' + task.id, error: error instanceof Error ? error.message : String(error) });
  }
}

export async function reconcileTasks(ctx: EngineCtx): Promise<void> {
  const { db, log } = ctx.deps;
  for (const run of db.read.listRuns([...RunState])) {
    for (const task of db.read.listTasks(run.id)) {
      if (task.state === 'building') {
        const sessions = db.read.listSessions({ task_id: task.id });
        if (sessions.some((s) => s.state === 'starting' || s.state === 'running' || s.state === 'ended')) continue;
        log.info('reconcile.step', { n: 4, task: task.id, session: null, action: 'build_crashed' });
        await applyLater(ctx).task(task.id, 'build_crashed', {
          expected_from: 'building',
          params: { failure_text: 'Orphaned task state at startup.' },
        });
      } else if (task.state === 'merged') {
        await cleanup(ctx, task, 12);
      } else if (task.state === 'skipped' || task.state === 'cancelled') {
        await cleanup(ctx, task, 13);
      }
    }
  }
}
