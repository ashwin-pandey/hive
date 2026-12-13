import type { EngineCtx } from './engine-state';
import { tick } from './tick';

/** Arms the periodic tick loop once: a tick now, then one every config.scheduler.tick_interval_ms until shutdown. */
export function startTickLoop(ctx: EngineCtx): void {
  const { deps, state } = ctx;
  const loop = async (): Promise<void> => {
    await tick(ctx);
    if (!state.shuttingDown) {
      deps.timers.setTimeout(() => {
        void loop();
      }, deps.config.scheduler.tick_interval_ms);
    }
  };
  deps.timers.setTimeout(() => {
    void loop();
  }, 0);
}
