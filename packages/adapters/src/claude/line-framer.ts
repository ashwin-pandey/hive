import { LINE_MAX_BYTES } from '../constants';

const encoder = new TextEncoder();

function byteLength(s: string): number {
  return encoder.encode(s).length;
}

/**
 * Splits a byte stream into complete text lines.
 *
 * Multi-byte characters split across chunks are kept whole by a streaming
 * UTF-8 decoder. Lines longer than `maxLineBytes` are dropped and counted in
 * `oversizeLines`; a line that grows past the limit without a newline is
 * dropped as soon as it crosses the limit and skipped up to its newline.
 */
export class LineFramer {
  private readonly decoder = new TextDecoder('utf-8');
  private readonly maxLineBytes: number;
  private pending = '';
  private dropping = false;
  private oversize = 0;

  constructor(maxLineBytes: number = LINE_MAX_BYTES) {
    this.maxLineBytes = maxLineBytes;
  }

  /** Complete lines found in this chunk. */
  push(chunk: Uint8Array): string[] {
    let text = this.decoder.decode(chunk, { stream: true });
    if (this.dropping) {
      const nl = text.indexOf('\n');
      if (nl === -1) return [];
      text = text.slice(nl + 1);
      this.dropping = false;
    }
    this.pending += text;
    const parts = this.pending.split('\n');
    this.pending = parts.pop() ?? '';
    const out: string[] = [];
    for (const raw of parts) {
      const line = this.accept(raw);
      if (line !== undefined) out.push(line);
    }
    if (byteLength(this.pending) > this.maxLineBytes) {
      this.pending = '';
      this.dropping = true;
      this.oversize += 1;
    }
    return out;
  }

  /** The final unterminated line (0 or 1 entries). */
  end(): string[] {
    this.pending += this.decoder.decode();
    if (this.dropping) {
      this.pending = '';
      return [];
    }
    const line = this.accept(this.pending);
    this.pending = '';
    return line === undefined ? [] : [line];
  }

  /** Lines dropped for exceeding the maximum size so far. */
  get oversizeLines(): number {
    return this.oversize;
  }

  /** Applies the line rules to one complete line; undefined if it is not returned. */
  private accept(raw: string): string | undefined {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (byteLength(line) > this.maxLineBytes) {
      this.oversize += 1;
      return undefined;
    }
    if (line.trim() === '') return undefined;
    return line;
  }
}
