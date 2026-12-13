import type { Timers } from '@orch/core/ports';
import { ApiError } from '../errors/api-error';

export function createIdempotencyGate(timers: Timers, waitMs = 10000): { run<T>(key: string, fn: () => Promise<T>): Promise<T> } {
  const inflight = new Map<string, Promise<void>>();
  return {
    async run<T>(key: string, fn: () => Promise<T>): Promise<T> {
      for (;;) {
        const current = inflight.get(key);
        if (current === undefined) break;
        let handle: { clear(): void } | undefined;
        const timeout = new Promise<'timeout'>((resolve) => {
          handle = timers.setTimeout(() => resolve('timeout'), waitMs);
        });
        const outcome = await Promise.race([current.then(() => 'done' as const), timeout]);
        handle?.clear();
        if (outcome === 'timeout') {
          throw new ApiError('idempotency_in_progress', 'A request with the same Idempotency-Key is still being processed.', {
            retry_after_s: 1,
          });
        }
      }
      let release: () => void = () => undefined;
      inflight.set(
        key,
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      );
      try {
        return await fn();
      } finally {
        inflight.delete(key);
        release();
      }
    },
  };
}
