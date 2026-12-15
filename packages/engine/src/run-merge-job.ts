import type { RunId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { MERGE_ERROR_RETRY_MS } from './engine-constants';
import { verifyMerged } from './effects/verify-merged';
import { applyTaskWithEvent } from './apply-task-with-event';
import { tailLines } from './tail-lines';
import { isBootstrapFastTest } from './prompt-vars/resolve-fast-test';
import { upgradeBootstrapFastTest } from './upgrade-bootstrap-fast-test';
import { widenScopeFromFailure } from './widen-scope-from-failure';

type MergeOutcome = { event: string; params: Record<string, unknown>; payload: Record<string, unknown>; sha: string | null; error: boolean };

/** Merges the oldest `merging` task of the run into the run branch and applies the result together with a merge.result event. */
export async function runMergeJob(ctx: EngineCtx, runId: RunId): Promise<void> {
  const { db, git, log, clock } = ctx.deps;
  const tasks = db.read
    .listTasks(runId)
    .filter((t) => t.state === 'merging')
    .sort((a, b) => a.updated_at - b.updated_at || a.n - b.n);
  const task = tasks[0];
  if (!task) return;
  const run = db.read.getRun(runId);
  if (!run) return;
  log.info('merge.start', { run: runId, task: task.id });

  let out: MergeOutcome;
  try {
    if (run.fast_test === null) throw new Error('fast_test missing');
    if (task.branch === null) throw new Error('task branch missing');
    const branch = task.branch;
    const fastTest = isBootstrapFastTest(run.fast_test) ? await upgradeBootstrapFastTest(ctx, run, 'refs/heads/' + branch) : run.fast_test;
    const res = await git.mergeTask(runId, branch, fastTest);
    if (res.kind === 'merged') {
      if (!(await verifyMerged(ctx, runId, branch))) throw new Error('merged branch is not contained in the run branch');
      out = {
        event: 'merge_ok',
        params: { merged_sha: res.sha },
        payload: { result: 'ok', merged_sha: res.sha, message: '' },
        sha: res.sha,
        error: false,
      };
    } else if (res.kind === 'red') {
      const added = await widenScopeFromFailure(ctx, run, task, res.output);
      const note = added.length === 0 ? '' : `\n\nHive added ${added.join(', ')} to your allowed files, because tests failed in them after your change was merged. Update those tests to match your change and keep the rest of the suite passing.`;
      out = {
        event: 'merge_red',
        params: { failure_text: 'fast_test failed after merge:\n' + tailLines(res.output, 40) + note },
        payload: { result: 'red', merged_sha: null, message: res.output.slice(0, 200) },
        sha: null,
        error: false,
      };
    } else {
      out = {
        event: 'merge_conflict',
        params: {},
        payload: { result: 'conflict', merged_sha: null, message: 'conflicts: ' + res.files.slice(0, 10).join(', ') },
        sha: null,
        error: false,
      };
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    out = { event: 'merge_error', params: {}, payload: { result: 'error', merged_sha: null, message }, sha: null, error: true };
  }

  const result = await applyTaskWithEvent(
    ctx,
    task.id,
    out.event,
    { expected_from: 'merging', params: out.params },
    (t) => {
      t.insertEvent({ run_id: runId, task_id: task.id, session_id: null, ts: clock.now(), kind: 'merge.result', payload: out.payload });
    },
  );
  if (!result.applied) return;
  if (out.error) ctx.state.mergeHold.set(runId, clock.mono() + MERGE_ERROR_RETRY_MS);
  log.info('merge.result', { run: runId, task: task.id, result: out.payload.result as string, sha: out.sha });
}
