import type { CheckResultInput } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { CHECKS_COMMIT_RETRIES } from './engine-constants';
import { ensureTaskWorktree } from './effects/ensure-task-worktree';
import { applyLater } from './apply-later';
import { buildChecksFailureText } from './build-failure-text';

export async function runChecksJob(ctx: EngineCtx, taskId: TaskId): Promise<void> {
  const { db, git, exit } = ctx.deps;
  const task = db.read.getTask(taskId);
  if (!task || task.state !== 'checking') return;
  const contract = JSON.parse(task.contract_json);

  await ensureTaskWorktree(ctx, taskId);

  let sha: string;
  try {
    const c = await git.finalCommit(taskId, 't' + task.n + ': ' + task.title, contract.allow_empty);
    sha = c.sha;
  } catch (err) {
    const n = (ctx.state.commitRetries.get(taskId) ?? 0) + 1;
    if (n < CHECKS_COMMIT_RETRIES) {
      ctx.state.commitRetries.set(taskId, n);
      return;
    }
    ctx.state.commitRetries.delete(taskId);
    const message = err instanceof Error ? err.message : String(err);
    await applyLater(ctx).task(taskId, 'checks_fail', {
      expected_from: 'checking',
      params: { checks: [], failure_text: 'Commit failed: ' + message },
    });
    return;
  }
  ctx.state.commitRetries.delete(taskId);

  const paths = await git.diffNames(taskId);
  const scope = exit.scopeCheck(contract, paths);
  const prot = exit.protectedCheck(contract, paths);
  const empty = exit.emptyDiffCheck(contract, paths);

  let contractRows: CheckResultInput[];
  if (scope.status === 'pass' && prot.status === 'pass' && empty.status === 'pass') {
    contractRows = await exit.runContract(taskId, contract);
  } else {
    contractRows = (contract.checks ?? []).map((ch: { id: string; label: string }) => ({
      kind: 'contract' as const,
      check_id: ch.id,
      label: ch.label,
      status: 'skipped' as const,
      exit_code: null,
      duration_ms: 0,
      output_tail: '',
    }));
  }

  const rows: CheckResultInput[] = [scope, prot, empty, ...contractRows];
  const failureText = buildChecksFailureText(rows);
  const stored: CheckResultInput[] = [
    { ...scope, output_tail: 'tip:' + sha + (scope.output_tail ? '\n' + scope.output_tail : '') },
    ...rows.slice(1),
  ];
  const event = rows.every((r) => r.status === 'pass') ? 'checks_pass' : 'checks_fail';
  await applyLater(ctx).task(taskId, event, {
    expected_from: 'checking',
    params: { checks: stored, failure_text: failureText },
  });
}
