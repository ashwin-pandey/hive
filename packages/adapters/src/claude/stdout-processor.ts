import type { Logger, SessionEvent, StreamSummary } from '@orch/core/ports';
import type { RawCapture } from './raw-capture';
import type { SummaryAccumulator } from './new-summary';
import { STDERR_LINE_MAX } from '../constants';
import { LineFramer } from './line-framer';
import { newSummary } from './new-summary';
import { finalizeSummary } from './finalize-summary';
import { ingestEvent } from './ingest-event';
import { normalizeLine } from './normalize-line';
import { truncate } from './truncate';

export interface StdoutProcessorOptions {
  onEvent: (e: SessionEvent) => void;
  raw: Pick<RawCapture, 'write'>;
  log: Logger;
  maxLineBytes?: number;                  // passed to LineFramer
  /** Provider-specific line parser; defaults to the Claude Code stream-json parser. */
  normalize?: (parsed: unknown, acc: SummaryAccumulator) => SessionEvent[];
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Stdout of one session: bytes -> lines (LineFramer) -> raw capture -> JSON.parse ->
 * normalizeLine -> onEvent. Folds every parsed line into one summary accumulator.
 * Never throws from push, end or the getters.
 */
export class StdoutProcessor {
  private readonly framer: LineFramer;
  private readonly acc: SummaryAccumulator;
  private readonly opts: StdoutProcessorOptions;
  private parseErrorCount = 0;

  constructor(opts: StdoutProcessorOptions) {
    this.opts = opts;
    this.framer = new LineFramer(opts.maxLineBytes);
    this.acc = newSummary();
  }

  push(chunk: Uint8Array): void {
    try {
      for (const line of this.framer.push(chunk)) this.handleLine(line);
    } catch (err) {
      this.logSafe('stdout push failed', errorMessage(err));
    }
  }

  /** Processes the final unterminated line. */
  end(): void {
    try {
      for (const line of this.framer.end()) this.handleLine(line);
    } catch (err) {
      this.logSafe('stdout end failed', errorMessage(err));
    }
  }

  /** Adds events produced outside stdout (for example a usage lookup after the process ended): folds them into the summary and emits them. */
  inject(events: SessionEvent[]): void {
    for (const e of events) {
      try {
        ingestEvent(this.acc, e);
      } catch (err) {
        this.logSafe('inject ingest failed', errorMessage(err));
      }
      this.emit(e);
    }
  }

  get summary(): StreamSummary {
    try {
      return finalizeSummary(this.acc);
    } catch (err) {
      this.logSafe('stdout summary failed', errorMessage(err));
      return finalizeSummary(newSummary());
    }
  }

  get parseErrors(): number {
    return this.parseErrorCount;
  }

  get oversizeLines(): number {
    return this.framer.oversizeLines;
  }

  private handleLine(line: string): void {
    try {
      this.opts.raw.write(line);
    } catch (err) {
      this.logSafe('raw capture write threw', errorMessage(err));
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      this.parseErrorCount += 1;
      this.emit({ type: 'stderr', text: truncate('[stdout non-json] ' + line, STDERR_LINE_MAX) });
      return;
    }

    for (const e of (this.opts.normalize ?? normalizeLine)(parsed, this.acc)) this.emit(e);
  }

  private emit(e: SessionEvent): void {
    try {
      this.opts.onEvent(e);
    } catch (err) {
      this.logSafe('onEvent threw', errorMessage(err));
    }
  }

  private logSafe(msg: string, error: string): void {
    try {
      this.opts.log.error(msg, { error });
    } catch {
      // logging must never break the session
    }
  }
}
