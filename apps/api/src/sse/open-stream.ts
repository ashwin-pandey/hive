import type { Reads } from '@orch/core/ports';
import type { EventRow, RunId } from '@orch/core/types';
import type { Broadcaster, Intervals } from '../api-deps';
import { toApiEvent } from '../views/record-views';
import { frameBye, frameConnected, frameEvent, framePing, frameReplayTooLarge, frameRetry } from './sse-frames';

export interface StreamSink { write(chunk: string): boolean; onDrain(cb: () => void): void; destroy(): void; end(): void }
export interface OpenStreamArgs {
  sink: StreamSink; reads: Reads; broadcaster: Broadcaster; intervals: Intervals; cursor: number | null; runId: RunId | null;
}
export interface OpenStream { close(): void; shutdown(): void }

export function openStream(a: OpenStreamArgs): OpenStream {
  let closed = false;
  let blocked = false;
  let lastSent = 0;
  let heartbeat: { clear(): void } | null = null;
  let unsubscribe: () => void = () => undefined;
  const queue: string[] = [];

  const close = (): void => {
    if (closed) return;
    closed = true;
    unsubscribe();
    heartbeat?.clear();
    queue.length = 0;
  };
  const flush = (): void => {
    while (!closed && !blocked && queue.length > 0) {
      const frame = queue.shift() as string;
      if (!a.sink.write(frame)) {
        blocked = true;
        a.sink.onDrain(() => { blocked = false; flush(); });
      }
    }
  };
  const send = (frame: string): void => {
    if (closed) return;
    queue.push(frame);
    if (queue.length > 1000) { a.sink.destroy(); close(); return; }
    flush();
  };
  const sendRow = (row: EventRow): void => {
    if (row.id <= lastSent) return;
    lastSent = row.id;
    send(frameEvent(toApiEvent(row) as { id: number; kind: string }));
  };

  unsubscribe = a.broadcaster.subscribe((row) => {
    if (a.runId === null || row.run_id === a.runId) sendRow(row);
  });
  send(frameRetry());
  heartbeat = a.intervals.setInterval(() => send(framePing()), 15000);
  if (a.cursor === null) {
    lastSent = a.reads.newestEventId();
    send(frameConnected(lastSent));
  } else if (a.reads.listEventsAfter({ after: a.cursor, limit: 5001 }).length > 5000) {
    send(frameReplayTooLarge(a.reads.newestEventId()));
    a.sink.end();
    close();
  } else {
    lastSent = a.cursor;
    for (const row of a.reads.listEventsAfter({ after: a.cursor, limit: 5000, ...(a.runId === null ? {} : { run_id: a.runId }) })) sendRow(row);
  }
  return {
    close,
    shutdown(): void {
      if (closed) return;
      a.sink.write(frameBye());
      a.sink.end();
      close();
    },
  };
}
