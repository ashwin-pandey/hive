import type { EngineCtx } from './engine-state';
import { tick } from './tick';

/** Kick: schedules one immediate tick. Ignored while shutting down, while a tick runs, or while one is already scheduled. */
export function requestTick(ctx: EngineCtx): void {
  const { state, deps } = ctx;
  if (state.shuttingDown || state.tickRunning || state.tickScheduled) return;
  state.tickScheduled = true;
  deps.timers.setTimeout(() => {
    state.tickScheduled = false;
    void tick(ctx);
  }, 0);
}
