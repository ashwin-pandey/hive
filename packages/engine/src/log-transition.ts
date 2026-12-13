import type { RunId, SessionId, TaskId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import type { ApplyResult, SessionParams } from './effect-types';

/**
 * Writes the spec log line for a transition that was just committed (engine-spec.md section 4).
 * Nothing is logged when the transition was refused or the row no longer exists.
 */
export function logTransition(
  ctx: EngineCtx,
  machine: 'task' | 'run' | 'session',
  id: string,
  r: ApplyResult,
  event: string,
  params?: SessionParams,
): void {
  if (!r.applied) return;
  const { read } = ctx.deps.db;
  const log = ctx.deps.log;

  if (machine === 'task') {
    const task = read.getTask(id as TaskId);
    if (!task) return;
    log.info('task.transition', {
      task: id,
      from: r.from,
      to: r.to,
      event,
      attempt: task.attempt,
      infra: task.infra_attempt,
      conflicts: task.conflict_rounds,
      fmt: task.format_retries,
    });
    return;
  }

  if (machine === 'run') {
    const run = read.getRun(id as RunId);
    if (!run) return;
    log.info('run.transition', {
      run: id,
      from: r.from,
      to: r.to,
      event,
      pause_reason: run.pause_reason ?? null,
    });
    return;
  }

  const session = read.getSession(id as SessionId);
  if (!session) return;
  if (event === 'spawn_ok') {
    log.info('session.running', { session: id, pid: session.pid });
  }
  if (r.to === 'ended') {
    log.info('session.end', {
      session: id,
      outcome: session.outcome,
      exit_reason: session.exit_reason,
      rule: params?.classification?.rule ?? null,
      exit_code: params?.exit_code ?? null,
      dur_ms: params?.finish?.duration_ms ?? null,
      tokens_in: session.tokens_in,
      tokens_out: session.tokens_out,
      cost_usd: params?.finish?.summary.tokens.cost_usd ?? null,
    });
  }
}
