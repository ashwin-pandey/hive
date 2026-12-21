import type { ProfileId, ResultFile, SessionId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import type { EffectParams } from './effect-types';
import { applyLater } from './apply-later';
import { readSessionEnd } from './session-end-file';
import { readJsonFile } from './read-json-file';
import { eventForBuilder } from './event-for-builder';
import { eventForQa } from './event-for-qa';
import { runQaGate } from './run-qa-gate';
import { validateVerdictFile } from './validate-verdict-file';
import { processPlannerEnded } from './process-planner-ended';

/** Applies the one task event an ended session causes. Idempotent. */
export function processEnded(ctx: EngineCtx, sessionId: SessionId): Promise<void> {
  const inflight = ctx.state.processing.get(sessionId);
  if (inflight !== undefined) return inflight;
  const p = processEndedOnce(ctx, sessionId).finally(() => {
    ctx.state.processing.delete(sessionId);
  });
  ctx.state.processing.set(sessionId, p);
  return p;
}

async function processEndedOnce(ctx: EngineCtx, sessionId: SessionId): Promise<void> {
  const { db, fs, paths, clock, config, exit, log } = ctx.deps;
  const later = applyLater(ctx);
  const settle = async (): Promise<void> => {
    await later.session(sessionId, 'settle', { expected_from: 'ended' });
  };

  const s = db.read.getSession(sessionId);
  if (s === null || s.state !== 'ended') return;

  if (s.exit_reason === 'killed_cancel' || s.exit_reason === 'killed_skip' || s.exit_reason === 'killed_run_cancel') {
    await settle();
    return;
  }
  if (s.role === 'planner') {
    if (s.exit_reason === 'reaped') await settle();
    else await processPlannerEnded(ctx, s);
    return;
  }

  const task = s.task_id === null ? null : db.read.getTask(s.task_id);
  const want = s.role === 'builder' ? 'building' : 'qa';
  if (task === null || task.state !== want) {
    await settle();
    return;
  }

  let event: string;
  let params: EffectParams;
  if (s.exit_reason === 'reaped') {
    if (s.role === 'builder') {
      event = 'build_reaped';
      params = { failure_text: 'Session was interrupted by a service restart.' };
    } else {
      event = 'qa_reaped';
      params = {};
    }
  } else {
    const end = await readSessionEnd(ctx, s.run_id, s.id);
    const maxTurns = config.roles[s.role].max_turns;
    const now = clock.now();
    const account_id = db.read.getProfile(s.profile_id)?.account_id as never;
    if (s.role === 'builder') {
      let result: ResultFile | null = null;
      if (s.result_status === 'done' || s.result_status === 'blocked' || s.result_status === 'needs_input') {
        result = (await readJsonFile(fs, paths.resultFile(s.run_id, task.n, s.attempt))) as ResultFile | null;
      }
      ({ event, params } = eventForBuilder({ session: s, end, result, maxTurns, now, account_id }));
    } else {
      let verdict = null;
      let classified = null;
      let gate: { ok: boolean; path: string | null } = { ok: true, path: null };
      if (s.outcome === 'done') {
        const vpath = `${paths.taskWorktree(task.id)}/.orch/out/verdict.json`;
        let text: string | null = null;
        try {
          text = await fs.readFile(vpath);
        } catch {
          text = null;
        }
        const parsed = text === null ? null : validateVerdictFile(text);
        verdict = parsed !== null && parsed.ok ? parsed.value : null;
        if (verdict !== null) {
          const builders = db.read.listSessions({ task_id: task.id, role: 'builder' });
          const last = builders[builders.length - 1];
          const builderProfile = (last?.profile_id ?? 'pf_000000') as ProfileId;
          classified = exit.classifyQa(verdict, builderProfile, s.profile_id);
          try {
            gate = await runQaGate(ctx, task, verdict.tests_added);
          } catch (e) {
            log.error('job.error', { job: 'qa_gate', error: e instanceof Error ? e.message : String(e) });
            gate = { ok: false, path: null };
          }
        }
      }
      ({ event, params } = eventForQa({ session: s, end, verdict, classified, gate, maxTurns, now, account_id }));
    }
  }

  const res = await later.task(task.id, event, {
    expected_from: want,
    params: { ...params, session_id: s.id } as never,
  });
  if (!res.applied) {
    await settle();
    return;
  }
  // Some transitions (build_done) do not close the session themselves; settling again is a no-op otherwise.
  await settle();
  ctx.kick();
}
