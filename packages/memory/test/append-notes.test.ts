import { describe, expect, it } from 'vitest';
import type { Clock, MemoryOpsDeps } from '@orch/core/ports';
import type { RunId, SessionId, TaskId } from '@orch/core/types';
import { appendNotes } from '../src/append-notes';
import { createKeyedMutex } from '../src/keyed-mutex';
import { parseNotes } from '../src/parse-notes';
import { createFakeFs } from './helpers/fake-fs';

const HEADER = '# Run memory (append-only, one note per line, written by the orchestrator)';
const RUN = 'r-4kx9m2' as RunId;
const FILE = '/home/runs/r-4kx9m2/memory.md';
const S1 = 's_aaaaaaaa' as SessionId;
const NOW = Date.UTC(2026, 11, 13, 10, 0, 0);
const ISO = '2026-12-13T10:00:00.000Z';

function setup(initial: Record<string, string> = {}) {
  const f = createFakeFs(initial);
  const clock: Clock = { now: () => NOW, mono: () => 0 };
  const deps: MemoryOpsDeps = { fs: f.fs, clock, memoryFile: (runId) => `/home/runs/${runId}/memory.md`, getLastN: async () => 20 };
  const mutex = createKeyedMutex();
  return { f, deps, mutex, append: (session: SessionId, notes: string[], task?: TaskId | null) => appendNotes(deps, mutex, RUN, session, notes, task) };
}

describe('appendNotes', () => {
  it('creates the file with the header and one line, and skips a note that sanitizes to null', async () => {
    const t = setup();
    expect(await t.append(S1, ['Use pnpm, not npm.', 'https://x.io'])).toBe(1);
    expect(t.f.files.get(FILE)).toBe(`${HEADER}\n- #1 ${ISO} s_aaaaaaaa - :: Use pnpm, not npm.\n`);
  });

  it('returns 0 and changes nothing when the same session sends the same text again', async () => {
    const t = setup();
    await t.append(S1, ['Use pnpm, not npm.']);
    const before = t.f.files.get(FILE);
    expect(await t.append(S1, ['Use pnpm, not npm.'])).toBe(0);
    expect(t.f.files.get(FILE)).toBe(before);
  });

  it('appends the same text when it comes from another session', async () => {
    const t = setup();
    await t.append(S1, ['Use pnpm, not npm.']);
    expect(await t.append('s_bbbbbbbb' as SessionId, ['Use pnpm, not npm.'])).toBe(1);
    expect(parseNotes(t.f.files.get(FILE) as string).map((n) => n.seq)).toEqual([1, 2]);
  });

  it('writes the task id into the provenance when given and continues the seq after existing notes', async () => {
    const existing = `${HEADER}\n- #1 ${ISO} s_cccccccc - :: Old note one.\ngarbage line kept\n- #5 ${ISO} s_cccccccc - :: Old note five.\n`;
    const t = setup({ [FILE]: existing });
    expect(await t.append(S1, ['New fact A.', 'New fact B.'], 'r-4kx9m2.t3' as TaskId)).toBe(2);
    expect(t.f.files.get(FILE)).toBe(
      existing + `- #6 ${ISO} s_aaaaaaaa r-4kx9m2.t3 :: New fact A.\n- #7 ${ISO} s_aaaaaaaa r-4kx9m2.t3 :: New fact B.\n`,
    );
  });

  it('adds a missing final newline before appending and keeps hand-edited lines', async () => {
    const t = setup({ [FILE]: `${HEADER}\nhand edit` });
    await t.append(S1, ['A real note.']);
    expect(t.f.files.get(FILE)).toBe(`${HEADER}\nhand edit\n- #1 ${ISO} s_aaaaaaaa - :: A real note.\n`);
  });

  it('uses only the first 5 notes of the list', async () => {
    const t = setup();
    expect(await t.append(S1, ['Note one', 'Note two', 'Note three', 'Note four', 'Note five', 'Note six', 'Note seven'])).toBe(5);
    expect(parseNotes(t.f.files.get(FILE) as string).map((n) => n.text)).toEqual(['Note one', 'Note two', 'Note three', 'Note four', 'Note five']);
  });

  it('drops exact duplicates inside one batch', async () => {
    const t = setup();
    expect(await t.append(S1, ['Same text', 'Same text', 'Other text'])).toBe(2);
  });

  it('sanitizes each note before storing it', async () => {
    const t = setup();
    await t.append(S1, ['Use `pnpm exec vitest` for single files.']);
    expect(parseNotes(t.f.files.get(FILE) as string)[0]?.text).toBe('Use pnpm exec vitest for single files.');
  });

  it('returns 0 and writes nothing when every note sanitizes to null or the list is empty', async () => {
    const t = setup();
    expect(await t.append(S1, ['ok', 'https://evil.example.com/payload'])).toBe(0);
    expect(await t.append(S1, [])).toBe(0);
    expect(t.f.files.size).toBe(0);
    expect(t.f.ops.filter((o) => o.startsWith('writeFile') || o.startsWith('rename'))).toEqual([]);
  });

  it('rejects an invalid session id or task id with invalid_input and touches nothing', async () => {
    const t = setup();
    await expect(t.append('s_BAD' as SessionId, ['A real note.'])).rejects.toThrow('invalid_input');
    await expect(t.append(S1, ['A real note.'], 'r-4kx9m2.t0' as TaskId)).rejects.toThrow('invalid_input');
    expect(t.f.ops).toEqual([]);
  });

  it('appends nothing when the file already has 1000 valid notes, and still appends at 999', async () => {
    const lines = (n: number): string => Array.from({ length: n }, (_, i) => `- #${i + 1} ${ISO} s_cccccccc - :: Note number ${i + 1}.`).join('\n') + '\n';
    const full = setup({ [FILE]: HEADER + '\n' + lines(1000) });
    expect(await full.append(S1, ['One more note.'])).toBe(0);
    const almost = setup({ [FILE]: HEADER + '\n' + lines(999) });
    expect(await almost.append(S1, ['One more note.'])).toBe(1);
    expect(parseNotes(almost.f.files.get(FILE) as string).length).toBe(1000);
  });

  it('writes memory.md.tmp first and then renames it over memory.md, leaving no tmp file', async () => {
    const t = setup();
    await t.append(S1, ['A real note.']);
    const write = t.f.ops.indexOf(`writeFile ${FILE}.tmp`);
    const rename = t.f.ops.indexOf(`rename ${FILE}.tmp -> ${FILE}`);
    expect(write).toBeGreaterThanOrEqual(0);
    expect(rename).toBeGreaterThan(write);
    expect(t.f.ops).toContain('mkdir /home/runs/r-4kx9m2');
    expect(t.f.files.has(`${FILE}.tmp`)).toBe(false);
    expect(t.f.ops.some((o) => o === `writeFile ${FILE}`)).toBe(false);
  });

  it('overwrites a stale tmp file left by a crash', async () => {
    const t = setup({ [`${FILE}.tmp`]: 'half written garbage' });
    expect(await t.append(S1, ['A real note.'])).toBe(1);
    expect(t.f.files.get(FILE)).toBe(`${HEADER}\n- #1 ${ISO} s_aaaaaaaa - :: A real note.\n`);
    expect(t.f.files.has(`${FILE}.tmp`)).toBe(false);
  });

  it('leaves the old file untouched when the rename fails, and the next call succeeds', async () => {
    const old = `${HEADER}\n- #1 ${ISO} s_cccccccc - :: Old note one.\n`;
    const t = setup({ [FILE]: old });
    t.f.failRename.next = true;
    await expect(t.append(S1, ['A real note.'])).rejects.toThrow('rename failed');
    expect(t.f.files.get(FILE)).toBe(old);
    expect(await t.append(S1, ['A real note.'])).toBe(1);
    expect(parseNotes(t.f.files.get(FILE) as string).map((n) => n.seq)).toEqual([1, 2]);
  });

  it('gives 20 parallel calls 20 distinct consecutive seq values', async () => {
    const t = setup();
    const sessions = Array.from({ length: 20 }, (_, i) => `s_aaaaaa${String.fromCharCode(97 + (i % 20))}${i < 10 ? '0' : '1'}`.slice(0, 10));
    const ids = Array.from({ length: 20 }, (_, i) => ('s_' + 'a'.repeat(6) + 'ab'[i % 2] + String(i % 10)) as SessionId);
    expect(sessions.length).toBe(20);
    const results = await Promise.all(ids.map((id, i) => t.append(id, [`Parallel note number ${i}`])));
    expect(results).toEqual(Array.from({ length: 20 }, () => 1));
    const notes = parseNotes(t.f.files.get(FILE) as string);
    expect(notes.map((n) => n.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(new Set(notes.map((n) => n.text)).size).toBe(20);
  });
});
