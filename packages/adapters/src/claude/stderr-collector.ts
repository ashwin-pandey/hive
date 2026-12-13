import type { StderrEvent } from '@orch/core/ports';
import { STDERR_EVENT_MAX, STDERR_LINE_MAX, STDERR_TAIL_BYTES } from '../constants';
import { truncate } from './truncate';

export interface StderrCollectorOptions {
  maxEvents?: number;
  lineMax?: number;
  tailBytes?: number;
}

/**
 * Turns stderr chunks into `stderr` events (one per non-blank line, capped at
 * `maxEvents` in total) and keeps the last `tailBytes` bytes of all stderr.
 */
export class StderrCollector {
  private readonly decoder = new TextDecoder('utf-8');
  private readonly maxEvents: number;
  private readonly lineMax: number;
  private readonly tailBytes: number;
  private pending = '';
  private emitted = 0;
  private tailBuf: Uint8Array = new Uint8Array(0);

  constructor(opts: StderrCollectorOptions = {}) {
    this.maxEvents = opts.maxEvents ?? STDERR_EVENT_MAX;
    this.lineMax = opts.lineMax ?? STDERR_LINE_MAX;
    this.tailBytes = opts.tailBytes ?? STDERR_TAIL_BYTES;
  }

  /** Events for the lines completed by this chunk. */
  push(chunk: Uint8Array): StderrEvent[] {
    this.appendTail(chunk);
    const text = this.pending + this.decoder.decode(chunk, { stream: true });
    const parts = text.split('\n');
    this.pending = parts.pop() ?? '';
    const events: StderrEvent[] = [];
    for (const line of parts) {
      const ev = this.toEvent(line);
      if (ev !== null) events.push(ev);
    }
    return events;
  }

  /** Event for the final unterminated line (0 or 1 events). */
  end(): StderrEvent[] {
    const text = this.pending + this.decoder.decode();
    this.pending = '';
    const ev = this.toEvent(text);
    return ev === null ? [] : [ev];
  }

  /** Last `tailBytes` bytes of all stderr pushed so far, decoded as UTF-8. */
  tail(): string {
    return new TextDecoder('utf-8').decode(this.tailBuf);
  }

  private toEvent(rawLine: string): StderrEvent | null {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line.trim() === '') return null;
    if (this.emitted >= this.maxEvents) return null;
    this.emitted += 1;
    return { type: 'stderr', text: truncate(line, this.lineMax) };
  }

  private appendTail(chunk: Uint8Array): void {
    const merged = new Uint8Array(this.tailBuf.length + chunk.length);
    merged.set(this.tailBuf, 0);
    merged.set(chunk, this.tailBuf.length);
    this.tailBuf = merged.length > this.tailBytes ? merged.slice(merged.length - this.tailBytes) : merged;
  }
}
