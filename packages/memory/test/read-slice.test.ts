import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSliceText } from '../src/read-slice';

interface SliceCase { name: string; file: string; n: number; expected: string }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/memory-cases.json', import.meta.url), 'utf8')) as { slice: SliceCase[] };

describe('readSliceText', () => {
  for (const c of fixture.slice) {
    it(`fixture: ${c.name}`, () => {
      expect(readSliceText(c.file, c.n)).toBe(c.expected);
    });
  }

  const file = [
    '# Run memory (append-only, one note per line, written by the orchestrator)',
    '- #1 2026-12-13T10:00:00.000Z s_aaaaaaaa - :: First note.',
    '- #2 2026-12-13T10:01:00.000Z s_bbbbbbbb - :: Second note.',
    '',
  ].join('\n');

  it('returns only the newest note for n = 1', () => {
    expect(readSliceText(file, 1)).toBe('- [s_bbbbbbbb] Second note.');
  });

  it('returns (none) for a negative n', () => {
    expect(readSliceText(file, -3)).toBe('(none)');
  });

  it('returns (none) for an empty file text', () => {
    expect(readSliceText('', 20)).toBe('(none)');
  });
});
