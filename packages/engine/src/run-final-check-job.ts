import type { RunId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { applyLater } from './apply-later';
import { createPullRequest } from './create-pull-request';
import { PR_RETRY_DELAYS_MS } from './engine-constants';
import { tailLines } from './tail-lines';
import { readSmokeConfig } from './read-smoke-config';

export async function runFinalCheckJob(ctx: EngineCtx, runId: RunId): Promise<void> {
  const { db, git, exit, clock, log, config } = ctx.deps;
  const run = db.read.getRun(runId);
  if (!run || run.state !== 'finishing') return;

  const pending = ctx.state.prRetries.get(runId);
  if (pending) {
    if (clock.mono() < pending.next_mono) return;
  } else {
    if (!run.fast_test) throw new Error('fast_test missing');
    const { path } = await git.prepareMergeWorktree(runId);
    const row = await exit.runFinalCheck(path, run.fast_test, config.exit_check.final_timeout_s);
    db.tx((t) => {
      const now = clock.now();
      const id = t.insertCheckResult({ run_id: runId, task_id: null, session_id: null, attempt: 0, ...row, created_at: now });
      t.insertEvent({
        run_id: runId,
        task_id: null,
        session_id: null,
        ts: now,
        kind: 'check.recorded',
        payload: {
          check_result_id: id,
          kind: row.kind,
          check_id: row.check_id,
          label: row.label,
          status: row.status,
          attempt: 0,
          exit_code: row.exit_code,
          duration_ms: row.duration_ms,
        },
      });
    });
    log.info('final.check', { run: runId, status: row.status });
    if (row.status !== 'pass') {
      await applyLater(ctx).run(runId, 'final_check_fail', {
        expected_from: 'finishing',
        params: { fix_failure_text: tailLines(row.output_tail, 60) },
      });
      return;
    }

    // End-to-end smoke test: the repository declares it in .hive/smoke.json. It runs on the integrated run branch,
    // after the full test suite, because tasks are built and reviewed one at a time and only this step sees them together.
    const smoke = await readSmokeConfig(ctx.deps.fs, path);
    if (smoke !== null) {
      let smokeRow: typeof row;
      let smokeArgv: string[] | undefined;
      if (smoke.ok) {
        smokeArgv = smoke.argv;
        const timeout = Math.min(smoke.timeout_s ?? config.exit_check.final_timeout_s, config.exit_check.final_timeout_s);
        smokeRow = { ...(await exit.runFinalCheck(path, smoke.argv, timeout)), check_id: 'smoke', label: 'Smoke test' };
      } else {
        smokeRow = { kind: 'final', check_id: 'smoke', label: 'Smoke test', status: 'error', exit_code: null, duration_ms: 0, output_tail: smoke.error };
      }
      db.tx((t) => {
        const now = clock.now();
        const id = t.insertCheckResult({ run_id: runId, task_id: null, session_id: null, attempt: 0, ...smokeRow, created_at: now });
        t.insertEvent({
          run_id: runId, task_id: null, session_id: null, ts: now, kind: 'check.recorded',
          payload: { check_result_id: id, kind: smokeRow.kind, check_id: smokeRow.check_id, label: smokeRow.label, status: smokeRow.status, attempt: 0, exit_code: smokeRow.exit_code, duration_ms: smokeRow.duration_ms },
        });
      });
      log.info('final.smoke', { run: runId, status: smokeRow.status });
      if (smokeRow.status !== 'pass') {
        await applyLater(ctx).run(runId, 'final_check_fail', {
          expected_from: 'finishing',
          params: { fix_failure_text: tailLines(smokeRow.output_tail, 60), ...(smokeArgv ? { smoke_test: smokeArgv } : {}) },
        });
        return;
      }
    }
  }

  const fresh = db.read.getRun(runId);
  if (!fresh || fresh.state !== 'finishing') return;
  try {
    await createPullRequest(ctx, fresh);
    ctx.state.prRetries.delete(runId);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const n = (ctx.state.prRetries.get(runId)?.n ?? 0) + 1;
    log.error('pr.failed', { run: runId, error: message, attempt: n });
    if (n < PR_RETRY_DELAYS_MS.length) {
      ctx.state.prRetries.set(runId, { n, next_mono: clock.mono() + PR_RETRY_DELAYS_MS[n - 1]! });
      return;
    }
    ctx.state.prRetries.delete(runId);
    db.tx((t) => {
      t.insertEvent({
        run_id: runId,
        task_id: null,
        session_id: null,
        ts: clock.now(),
        kind: 'error',
        payload: { code: 'pr_failed', message, scope: 'run:' + runId },
      });
    });
  }
  await applyLater(ctx).run(runId, 'final_check_pass', { expected_from: 'finishing' });
}
