import { dirname } from 'node:path';
import type { RateLimitEvent, SessionEvent, SessionLogLine } from '@orch/core/ports';
import type { EngineCtx } from './engine-state';
import { EVENT_BATCH_MS } from './engine-constants';

/** Per-session buffer holder. The engine keeps one per live session (LiveSession.buffer / flushTimer). */
export interface SinkHolder {
  buffer: SessionLogLine[];
  flushTimer: { clear(): void } | null;
}

export interface EventSink {
  onEvent(e: SessionEvent): void;
  start(): void;
  flush(): Promise<void>;
  stop(): void;
}

/**
 * Collects the events of one session in memory and appends them to its log file every EVENT_BATCH_MS.
 * `rate_limit` events are also handed to `onRate` at once.
 */
export function createEventSink(
  ctx: EngineCtx,
  holder: SinkHolder,
  logPath: string,
  onRate: (e: RateLimitEvent) => void,
): EventSink {
  const { deps } = ctx;
  let stopped = false;

  const flush = async (): Promise<void> => {
    const lines = holder.buffer.splice(0);
    if (lines.length === 0) return;
    try {
      await deps.fs.mkdir(dirname(logPath), { recursive: true });
      await deps.fs.appendFile(logPath, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
    } catch (err) {
      // Keep the lines (in order, ahead of anything buffered since) so the next flush retries them.
      holder.buffer.unshift(...lines);
      deps.log.error('job.error', {
        job: 'session-log:' + logPath,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const tick = async (): Promise<void> => {
    await flush();
    if (!stopped) arm();
  };

  const arm = (): void => {
    holder.flushTimer = deps.timers.setTimeout(() => {
      void tick();
    }, EVENT_BATCH_MS);
  };

  return {
    onEvent(e: SessionEvent): void {
      holder.buffer.push({ ts: deps.clock.now(), event: e });
      if (e.type === 'rate_limit') onRate(e);
    },
    start(): void {
      arm();
    },
    flush,
    stop(): void {
      stopped = true;
      holder.flushTimer?.clear();
      holder.flushTimer = null;
    },
  };
}
