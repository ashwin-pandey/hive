import { describe, expect, it } from 'vitest';
import { tailOutput } from '../src/tail-output';

describe('tailOutput', () => {
  it('keeps the last maxLines lines (spec example 25)', () => {
    expect(tailOutput('a\nb\nc\nd\ne\n', 3)).toBe('c\nd\ne');
  });

  it('normalizes carriage returns and strips ANSI colors (spec example 26)', () => {
    expect(tailOutput('x\r\ny\rz\u001b[31mred\u001b[0m\n')).toBe('x\ny\nzred');
  });

  it('returns an empty string for empty input (spec example 27)', () => {
    expect(tailOutput('', 200)).toBe('');
    expect(tailOutput('\n\n')).toBe('');
  });

  it('strips OSC sequences and control characters but keeps tabs', () => {
    expect(tailOutput('a\u001b]0;title\u0007b\tc\u0000d\u0007e')).toBe('ab\tcde');
  });

  it('keeps all lines when there are fewer than maxLines', () => {
    expect(tailOutput('a\nb', 5)).toBe('a\nb');
  });

  it('defaults to 200 lines', () => {
    const text = Array.from({ length: 250 }, (_, i) => 'l' + (i + 1)).join('\n');
    const out = tailOutput(text).split('\n');
    expect(out).toHaveLength(200);
    expect(out[0]).toBe('l51');
    expect(out[199]).toBe('l250');
  });

  it('cuts to maxBytes and drops the partial first line', () => {
    // lines of 10 bytes each ("line-NN\n" is 8 bytes; use fixed width text)
    const text = ['aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc', 'dddddddddd'].join('\n');
    // total 43 bytes; keep last 25 bytes = "bbbbbbbb\ncccccccccc\nddddddddd" tail -> starts inside line b
    expect(tailOutput(text, 200, 25)).toBe('cccccccccc\ndddddddddd');
  });

  it('keeps a first line completely when the byte cut lands right after a newline', () => {
    const text = ['aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc'].join('\n'); // 32 bytes
    expect(tailOutput(text, 200, 21)).toBe('bbbbbbbbbb\ncccccccccc');
  });

  it('removes a leading broken multi-byte character produced by the byte cut', () => {
    // each "é" is 2 bytes; "éé\nxy" = 4 + 1 + 2 = 7 bytes. maxBytes 6 cuts inside the first é.
    const out = tailOutput('éé\nxy', 200, 6);
    expect(out).toBe('xy');
  });

  it('keeps a single over-long line truncated from the left when it has no newline', () => {
    expect(tailOutput('0123456789', 200, 4)).toBe('6789');
  });
});
