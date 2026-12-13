import { describe, expect, it } from 'vitest';
import type { Logger } from '@orch/core/ports';
import { RawCapture } from '../../src/claude/raw-capture';

function setup(failOn?: number) {
  const writes: string[] = [];
  const warnings: string[] = [];
  let calls = 0;
  const fs = { appendFile: async (_p: string, data: string) => { calls += 1; if (failOn === calls) throw new Error('disk full'); writes.push(data); } };
  const log: Logger = { debug: () => undefined, info: () => undefined, error: () => undefined, warn: (m) => { warnings.push(m); } };
  return { writes, warnings, fs, log, calls: () => calls };
}
const MARKER = (n: number) => `{"type":"orch_marker","truncated":true,"limit_bytes":${n}}\n`;

describe('RawCapture', () => {
  it('appends every line followed by a newline, in order', async () => {
    const t = setup();
    const raw = new RawCapture(t.fs, t.log, '/raw.jsonl');
    raw.write('{"a":1}');
    raw.write('{"b":2}');
    await raw.flush();
    expect(t.writes.join('')).toBe('{"a":1}\n{"b":2}\n');
    expect(raw.truncated).toBe(false);
  });
  it('does nothing when the path is empty', async () => {
    const t = setup();
    const raw = new RawCapture(t.fs, t.log, '');
    raw.write('x');
    await raw.flush();
    expect(t.calls()).toBe(0);
    expect(raw.truncated).toBe(false);
  });
  it('keeps a line that fills the cap exactly', async () => {
    const t = setup();
    const raw = new RawCapture(t.fs, t.log, '/r', 22);
    raw.write('a'.repeat(10));
    raw.write('b'.repeat(10));
    await raw.flush();
    expect(t.writes.join('')).toBe('a'.repeat(10) + '\n' + 'b'.repeat(10) + '\n');
    expect(raw.truncated).toBe(false);
  });
  it('writes one marker instead of the first line that would exceed the cap and then stops', async () => {
    const t = setup();
    const raw = new RawCapture(t.fs, t.log, '/r', 30);
    for (const c of ['a', 'b', 'c', 'd']) raw.write(c.repeat(10));
    await raw.flush();
    expect(t.writes.join('')).toBe('a'.repeat(10) + '\n' + 'b'.repeat(10) + '\n' + MARKER(30));
    expect(raw.truncated).toBe(true);
  });
  it('uses the 8 MiB default cap in the marker', async () => {
    const t = setup();
    const raw = new RawCapture(t.fs, t.log, '/r');
    raw.write('x'.repeat(8388608));
    await raw.flush();
    expect(t.writes).toEqual([MARKER(8388608)]);
  });
  it('counts bytes, not characters', async () => {
    const t = setup();
    const raw = new RawCapture(t.fs, t.log, '/r', 9);
    raw.write('€€€');
    await raw.flush();
    expect(t.writes).toEqual([MARKER(9)]);
  });
  it('logs a write error once, stops capturing, never rejects and does not mark truncated', async () => {
    const t = setup(1);
    const raw = new RawCapture(t.fs, t.log, '/r');
    raw.write('one');
    raw.write('two');
    await expect(raw.flush()).resolves.toBeUndefined();
    raw.write('three');
    await raw.flush();
    expect(t.writes).toEqual([]);
    expect(t.warnings.length).toBe(1);
    expect(raw.truncated).toBe(false);
  });
});
