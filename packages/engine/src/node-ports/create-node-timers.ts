import type { Timers } from '@orch/core/ports';

export interface NodeTimers extends Timers {
  setInterval(fn: () => void, ms: number): { clear(): void };
}

/**
 * Production Timers port backed by the global timer functions.
 * The globals are looked up at call time so test fake timers apply.
 * A pending timer never keeps the process alive (unref).
 * clear() is idempotent: clearing a fired or cleared timer does nothing.
 */
export function createNodeTimers(): NodeTimers {
  return {
    setTimeout(fn: () => void, ms: number) {
      const handle = globalThis.setTimeout(fn, ms);
      handle.unref?.();
      return {
        clear(): void {
          globalThis.clearTimeout(handle);
        },
      };
    },
    setInterval(fn: () => void, ms: number) {
      const handle = globalThis.setInterval(fn, ms);
      handle.unref?.();
      return {
        clear(): void {
          globalThis.clearInterval(handle);
        },
      };
    },
  };
}
