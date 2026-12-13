import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTE_LINE, parseNotes } from '../src/parse-notes';

interface ParseCase { name: string; file: string; expected: unknown }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/memory-cases.json', import.meta.url), 'utf8')) as { parse: ParseCase[] };

describe('parseNotes', () => {
  for (const c of fixture.parse) {
    it(`fixture: ${c.name}`, () => {
      expect(parseNotes(c.file)).toEqual(c.expected);
    });
  }

  it('returns an empty list for a header-only file and for an empty string', () => {
    expect(parseNotes('# Run memory (append-only, one note per line, written by the orchestrator)\n')).toEqual([]);
    expect(parseNotes('')).toEqual([]);
  });

  it('keeps the text after the first " :: " even when it contains " :: " again', () => {
    const notes = parseNotes('- #1 2026-12-13T10:00:00.000Z s_aaaaaaaa - :: key :: value pair\n');
    expect(notes.length).toBe(1);
    expect(notes[0]?.text).toBe('key :: value pair');
  });

  it('converts the timestamp with Date.parse and maps "-" to a null task id', () => {
    const notes = parseNotes('- #7 2026-12-13T10:05:00.000Z s_bbbbbbbb - :: Planner assumed Node 26.\n');
    expect(notes).toEqual([{ seq: 7, session_id: 's_bbbbbbbb', task_id: null, text: 'Planner assumed Node 26.', created_at: Date.UTC(2026, 11, 13, 10, 5, 0) }]);
  });

  it('ignores lines with a bad session id, a bad task id, a timestamp without milliseconds or an empty text', () => {
    const bad = [
      '- #1 2026-12-13T10:00:00.000Z s_short - :: text here',
      '- #2 2026-12-13T10:00:00.000Z s_aaaaaaaa r-4kx9m2.t0 :: text here',
      '- #3 2026-12-13T10:00:00Z s_aaaaaaaa - :: text here',
      '- #4 2026-12-13T10:00:00.000Z s_aaaaaaaa - :: ',
    ].join('\n');
    expect(parseNotes(bad)).toEqual([]);
  });
});

describe('NOTE_LINE', () => {
  it('matches one valid line and captures seq, timestamp, session, task and text', () => {
    const m = NOTE_LINE.exec('- #12 2026-12-13T10:00:00.000Z s_aaaaaaaa r-4kx9m2.t3 :: Use pnpm, not npm.');
    expect(m).not.toBeNull();
    expect(m?.slice(1)).toEqual(['12', '2026-12-13T10:00:00.000Z', 's_aaaaaaaa', 'r-4kx9m2.t3', 'Use pnpm, not npm.']);
  });

  it('does not match the header or garbage', () => {
    expect(NOTE_LINE.test('# Run memory (append-only, one note per line, written by the orchestrator)')).toBe(false);
    expect(NOTE_LINE.test('garbage line that is ignored')).toBe(false);
  });
});
