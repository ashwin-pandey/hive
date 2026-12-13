import { describe, expect, it } from 'vitest';
import { LineFramer } from '../../src/claude/line-framer';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
function feed(f: LineFramer, chunks: Uint8Array[]): string[] {
  const out: string[] = [];
  for (const c of chunks) out.push(...f.push(c));
  out.push(...f.end());
  return out;
}

describe('LineFramer', () => {
  it('returns each complete line of one chunk and nothing for the partial rest until end()', () => {
    const f = new LineFramer();
    expect(f.push(enc('{"a":1}\n{"b":2}\n{"c"'))).toEqual(['{"a":1}', '{"b":2}']);
    expect(f.end()).toEqual(['{"c"']);
  });
  it('parses a final line without a newline', () => {
    expect(feed(new LineFramer(), [enc('one\ntwo')])).toEqual(['one', 'two']);
  });
  it('skips blank lines and removes a trailing carriage return', () => {
    expect(feed(new LineFramer(), [enc('a\r\n\r\n   \n\nb\r\n')])).toEqual(['a', 'b']);
  });
  it('gives the same lines when the input is split at every byte offset (multi-byte characters included)', () => {
    const bytes = enc('{"t":"€uro ✓"}\n{"u":"é"}\n\nlast €');
    const whole = feed(new LineFramer(), [bytes]);
    expect(whole).toEqual(['{"t":"€uro ✓"}', '{"u":"é"}', 'last €']);
    for (let i = 0; i <= bytes.length; i++) expect(feed(new LineFramer(), [bytes.slice(0, i), bytes.slice(i)])).toEqual(whole);
  });
  it('gives the same lines when every byte is its own chunk', () => {
    const bytes = enc('é€\nx\n');
    expect(feed(new LineFramer(), Array.from(bytes, (b) => Uint8Array.of(b)))).toEqual(['é€', 'x']);
  });
  it('drops a complete line longer than the maximum and counts it once', () => {
    const f = new LineFramer(10);
    expect(feed(f, [enc('short\n' + 'x'.repeat(11) + '\nok\n')])).toEqual(['short', 'ok']);
    expect(f.oversizeLines).toBe(1);
  });
  it('keeps a line of exactly the maximum number of bytes', () => {
    const f = new LineFramer(10);
    expect(feed(f, [enc('x'.repeat(10) + '\n')])).toEqual(['x'.repeat(10)]);
    expect(f.oversizeLines).toBe(0);
  });
  it('drops a line that grows past the maximum without a newline, counts it once, and recovers at the next newline', () => {
    const f = new LineFramer(10);
    expect(f.push(enc('abcdefghijkl'))).toEqual([]);
    expect(f.oversizeLines).toBe(1);
    expect(f.push(enc('mnop'))).toEqual([]);
    expect(f.push(enc('qr\nok\n'))).toEqual(['ok']);
    expect(f.oversizeLines).toBe(1);
  });
  it('counts a dropped line that is still unfinished at end() and returns nothing for it', () => {
    const f = new LineFramer(10);
    f.push(enc('abcdefghijkl'));
    expect(f.end()).toEqual([]);
    expect(f.oversizeLines).toBe(1);
  });
  it('drops a 2 MiB line with the default maximum and still reads the next line', () => {
    const f = new LineFramer();
    const big = enc('x'.repeat(2 * 1024 * 1024));
    const out: string[] = [];
    for (let i = 0; i < big.length; i += 65536) out.push(...f.push(big.slice(i, i + 65536)));
    out.push(...f.push(enc('\n{"a":1}\n')));
    expect(out).toEqual(['{"a":1}']);
    expect(f.oversizeLines).toBe(1);
  });
});
