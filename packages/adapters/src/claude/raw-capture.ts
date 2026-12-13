import type { Fs, Logger } from '@orch/core/ports';
import { RAW_CAP_BYTES } from '../constants';

const encoder = new TextEncoder();

/**
 * Appends raw provider stdout lines to a log file, capped at `capBytes` (UTF-8 bytes, newlines included).
 * Decisions are made synchronously in `write`; appends run one after another in call order.
 * Never throws and never rejects: a failed append logs one warning and stops capturing.
 */
export class RawCapture {
  private total = 0;
  private hitCap = false;
  private failed = false;
  private chain: Promise<void> = Promise.resolve();
  private readonly enabled: boolean;

  constructor(
    private readonly fs: Pick<Fs, 'appendFile'>,
    private readonly log: Logger,
    private readonly path: string,
    private readonly capBytes: number = RAW_CAP_BYTES,
  ) {
    this.enabled = path !== '';
  }

  /** `line` is written without its newline. */
  write(line: string): void {
    if (!this.enabled || this.hitCap || this.failed) return;
    const data = line + '\n';
    const bytes = encoder.encode(data).length;
    if (this.total + bytes > this.capBytes) {
      this.hitCap = true;
      this.enqueue(`{"type":"orch_marker","truncated":true,"limit_bytes":${this.capBytes}}\n`);
      return;
    }
    this.total += bytes;
    this.enqueue(data);
  }

  /** Resolves when every queued append has finished. Never rejects. */
  flush(): Promise<void> {
    return this.chain;
  }

  /** True when the cap was hit. */
  get truncated(): boolean {
    return this.hitCap;
  }

  private enqueue(data: string): void {
    this.chain = this.chain.then(() => this.append(data));
  }

  private async append(data: string): Promise<void> {
    if (this.failed) return;
    try {
      await this.fs.appendFile(this.path, data);
    } catch (err) {
      this.failed = true;
      try {
        this.log.warn('raw capture write failed', {
          path: this.path,
          error: err instanceof Error ? err.message : String(err),
        });
      } catch {
        // logging must never break the session
      }
    }
  }
}
