import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { StderrCollector } from '../../src/claude/stderr-collector';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const fx = (name: string): string => readFileSync(new URL(`../../fixtures/claude/${name}`, import.meta.url), 'utf8');

describe('StderrCollector', () => {
  for (const name of ['ok', 'permission-denied', 'max-turns', 'bad-model']) {
    it(`fixture ${name}: stderr events equal the expected file`, () => {
      const exp = JSON.parse(fx(`${name}.expected.json`)) as { stderr_fixture: string; stderr_events: unknown[] };
      const c = new StderrCollector();
      const events = [...c.push(enc(fx(exp.stderr_fixture))), ...c.end()];
      expect(events).toEqual(exp.stderr_events);
    });
  }
  it('emits one event per complete non-blank line and flushes the partial last line at end()', () => {
    const c = new StderrCollector();
    expect(c.push(enc('one\n\n  \ntwo\r\nthr'))).toEqual([{ type: 'stderr', text: 'one' }, { type: 'stderr', text: 'two' }]);
    expect(c.push(enc('ee'))).toEqual([]);
    expect(c.end()).toEqual([{ type: 'stderr', text: 'three' }]);
  });
  it('handles a multi-byte character split across chunks', () => {
    const bytes = enc('€\n');
    const c = new StderrCollector();
    expect([...c.push(bytes.slice(0, 1)), ...c.push(bytes.slice(1, 2)), ...c.push(bytes.slice(2))]).toEqual([{ type: 'stderr', text: '€' }]);
  });
  it('cuts a line at the line maximum and appends the ellipsis', () => {
    const c = new StderrCollector({ lineMax: 5 });
    expect(c.push(enc('abcdefgh\nabcde\n'))).toEqual([{ type: 'stderr', text: 'abcde…' }, { type: 'stderr', text: 'abcde' }]);
  });
  it('emits at most maxEvents events (default 200) but the tail still sees everything', () => {
    const c = new StderrCollector({ maxEvents: 2 });
    expect(c.push(enc('a\nb\nc\nd\n')).map((e) => e.text)).toEqual(['a', 'b']);
    expect(c.tail()).toBe('a\nb\nc\nd\n');
    const d = new StderrCollector();
    expect(d.push(enc('l\n'.repeat(250))).length).toBe(200);
  });
  it('keeps only the last tailBytes bytes in tail() (default 16384)', () => {
    const c = new StderrCollector({ tailBytes: 8 });
    c.push(enc('0123456789\n'));
    c.push(enc('abcdef\n'));
    expect(c.tail()).toBe('9\nabcdef\n'.slice(-8));
    const big = new StderrCollector();
    big.push(enc('x'.repeat(20000)));
    expect(enc(big.tail()).length).toBe(16384);
  });
  it('returns an empty tail and no events when nothing was written', () => {
    const c = new StderrCollector();
    expect(c.tail()).toBe('');
    expect(c.end()).toEqual([]);
  });
});
