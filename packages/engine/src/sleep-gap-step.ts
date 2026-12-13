import type { EpochMs } from '@orch/core/types';
import { extendDeadlines } from '@orch/core/scheduler/extend-deadlines';
import type { EngineCtx } from './engine-state';

/**
 * Tick step 1 (engine-spec.md section 14): when the wall clock jumped by more than
 * `sleep_gap_threshold_ms` since the last tick, every live session deadline is moved by the gap.
 * Always ends by recording `now` as the last tick time.
 */
export function sleepGapStep(ctx: EngineCtx, now: EpochMs): void {
  const { state, deps } = ctx;
  const deadlines = [...state.live.values()].map((l) => ({
    session_id: l.id,
    deadline_mono: l.run.getDeadlineMono(),
  }));
  const gap = extendDeadlines({
    last_tick_ms: state.lastTickMs,
    now_ms: now,
    threshold_ms: deps.config.scheduler.sleep_gap_threshold_ms,
    deadlines,
  });

  if (gap.extended) {
    for (const d of gap.deadlines) {
      state.live.get(d.session_id)?.run.setDeadlineMono(d.deadline_mono);
    }
    deps.db.tx((t) => {
      t.insertEvent({
        run_id: null,
        task_id: null,
        session_id: null,
        ts: now,
        kind: 'tick.gap',
        payload: { gap_ms: gap.gap_ms, extended: true },
      });
    });
    deps.log.warn('tick.gap', { gap_ms: gap.gap_ms, sessions: state.live.size });
  }

  state.lastTickMs = now;
}
