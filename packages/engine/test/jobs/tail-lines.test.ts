import { describe, it, expect } from 'vitest';
import { tailLines } from '../../src/tail-lines';
import { buildChecksFailureText } from '../../src/build-failure-text';

const row = (kind: string, id: string, status: string, code: number | null, out = '') => ({ kind, check_id: id, label: id, status, exit_code: code, duration_ms: 1, output_tail: out }) as never;
describe('tailLines', () => {
  it('keeps the last n lines', () => {
    expect(tailLines('a\nb\nc\nd', 2)).toBe('c\nd');
    expect(tailLines('a\nb', 5)).toBe('a\nb');
    expect(tailLines('', 3)).toBe('');
  });
  it('ignores one trailing newline', () => {
    expect(tailLines('a\nb\nc\n', 2)).toBe('b\nc');
  });
});
describe('buildChecksFailureText', () => {
  it('lists each failing check as kind/id: status (exit code) with the last 40 output lines', () => {
    const out = Array.from({ length: 50 }, (_v, i) => `l${i + 1}`).join('\n');
    const text = buildChecksFailureText([row('scope', 'scope', 'pass', null), row('contract', 'test', 'fail', 1, out), row('contract', 'lint', 'timeout', null, 'slow')]);
    const lines = text.split('\n');
    expect(lines[0]).toBe('contract/test: fail (exit 1)');
    expect(lines[1]).toBe('l11');
    expect(lines[40]).toBe('l50');
    expect(lines[41]).toBe('contract/lint: timeout (exit none)');
    expect(lines[42]).toBe('slow');
    expect(lines.length).toBe(43);
  });
  it('skipped and passing checks are not listed; no failure gives an empty string', () => {
    expect(buildChecksFailureText([row('scope', 'scope', 'pass', null), row('contract', 'test', 'skipped', null)])).toBe('');
  });
  it('is cut to the last 4000 characters', () => {
    const text = buildChecksFailureText([row('contract', 'test', 'fail', 1, 'x'.repeat(10) + '\n' + 'y'.repeat(5000))]);
    expect(text.length).toBe(4000);
    expect(text.endsWith('y')).toBe(true);
  });
});
