import type { RunFinish } from '@orch/core/ports';
import type { SessionState } from '@orch/core/enums';
import { classifyOutcome } from '@orch/adapters/classify-outcome';
import type { EngineCtx, SessionHandle } from './engine-state';
import type { SessionFiles } from './read-session-files';
import type { SessionParams } from './effect-types';
import { applyLater } from './apply-later';
import { writeSessionEnd } from './session-end-file';
import { processEnded } from './process-ended';

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function chooseEvent(finish: RunFinish): string {
  if (finish.spawn_failed) return 'spawn_fail';
  switch (finish.cancel_reason) {
    case 'timeout': return 'timeout';
    case 'cancel': return 'kill_cancel';
    case 'skip': return 'kill_skip';
    case 'run_cancel': return 'kill_run_cancel';
    case 'shutdown':
    case 'reap': return 'reaped';
    default: return 'process_exit';
  }
}

/** Classifies a finished process, writes its end file, ends the session and processes the result. Never rejects. */
export async function endSession(
  ctx: EngineCtx,
  h: SessionHandle,
  finish: RunFinish,
  files: SessionFiles,
  limitMessage: { resets_at: number | null } | null,
): Promise<void> {
  if (ctx.state.shuttingDown && finish.cancel_reason === 'shutdown') return;
  const { clock, config, log } = ctx.deps;
  const sessionId = h.session.id;
  const taskId = h.session.task_id;
  if (taskId !== null) ctx.state.ending.add(taskId);
  try {
    const classification = classifyOutcome({
      role: h.session.role,
      now: clock.now(),
      spawn_failed: finish.spawn_failed,
      cancel_reason: finish.cancel_reason,
      exit_code: finish.exit_code,
      signal: finish.signal,
      summary: finish.summary,
      limit_message: limitMessage,
      file: files.file,
    });

    try {
      await writeSessionEnd(ctx, h.run.id, sessionId, {
        stderr_tail: finish.stderr_tail,
        result_text: finish.summary.result?.result_text ?? null,
        denials: finish.summary.denials,
        limit: classification.limit ? { resets_at: classification.limit.resets_at, account_id: h.account.id } : null,
        subtype: finish.summary.result?.subtype ?? null,
        max_turns: config.roles[h.session.role].max_turns,
        file_state: files.file.state,
        file_errors: files.errors,
        planner_json: files.planner_json,
      });
    } catch (e) {
      log.error('job.error', { job: `end-file:${sessionId}`, error: errText(e) });
    }

    const event = chooseEvent(finish);
    const expected_from: SessionState = event === 'spawn_fail' ? 'starting' : 'running';
    const params: SessionParams = { finish, exit_code: finish.exit_code };
    if (event === 'process_exit') params.classification = classification;
    await applyLater(ctx).session(sessionId, event, { expected_from, params });

    await processEnded(ctx, sessionId);
    ctx.kick();
  } catch (e) {
    log.error('job.error', { job: `end-session:${sessionId}`, error: errText(e) });
  } finally {
    if (taskId !== null) ctx.state.ending.delete(taskId);
  }
}
