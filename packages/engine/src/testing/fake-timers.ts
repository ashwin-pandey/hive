// Hand-driven timers for tests: nothing runs until the test calls fire().
import type { Timers } from '@orch/core/ports';

export interface FakeTimers extends Timers {
  /** Every delay ever passed to setTimeout, in call order (cleared and fired timers included). */
  delays: number[];
  /** Number of timers that are neither cleared nor fired. */
  count(): number;
  /** Runs the oldest live timer and removes it. Returns false when none is live. */
  fire(): boolean;
}

interface Entry {
  fn: () => void;
  cleared: boolean;
}

export function createFakeTimers(): FakeTimers {
  const entries: Entry[] = [];
  const delays: number[] = [];

  return {
    delays,

    setTimeout(fn: () => void, ms: number): { clear(): void } {
      delays.push(ms);
      const entry: Entry = { fn, cleared: false };
      entries.push(entry);
      return {
        clear(): void {
          entry.cleared = true;
        },
      };
    },

    count(): number {
      return entries.filter((e) => !e.cleared).length;
    },

    fire(): boolean {
      const index = entries.findIndex((e) => !e.cleared);
      if (index < 0) return false;
      const [entry] = entries.splice(index, 1);
      entry.fn();
      return true;
    },
  };
}
