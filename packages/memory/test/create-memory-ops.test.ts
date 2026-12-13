import { describe, expect, it } from 'vitest';
import type { Clock, MemoryOpsDeps } from '@orch/core/ports';
import type { RunId, SessionId, TaskId } from '@orch/core/types';
import { createMemoryOps } from '../src/create-memory-ops';
import { createFakeFs } from './helpers/fake-fs';

const RUN = 'r-4kx9m2' as RunId;
const FILE = '/home/runs/r-4kx9m2/memory.md';
const NOW = Date.UTC(2026, 11, 13, 10, 0, 0);

function setup(lastN = 20, initial: Record<string, string> = {}) {
  const f = createFakeFs(initial);
  const clock: Clock = { now: () => NOW, mono: () => 0 };
  const deps: MemoryOpsDeps = { fs: f.fs, clock, memoryFile: (runId) => `/home/runs/${runId}/memory.md`, getLastN: async () => lastN };
  return { f, ops: createMemoryOps(deps) };
}

describe('createMemoryOps', () => {
  it('exposes sanitizeNote with the spec behavior', () => {
    const { ops } = setup();
    expect(ops.sanitizeNote('Use `pnpm exec vitest` for single files.')).toBe('Use pnpm exec vitest for single files.');
    expect(ops.sanitizeNote('ok')).toBeNull();
  });

  it('readSlice and listNotes of a run without a memory file give (none) and an empty list', async () => {
    const { ops } = setup();
    expect(await ops.readSlice(RUN)).toBe('(none)');
    expect(await ops.listNotes(RUN)).toEqual([]);
  });

  it('appendNotes then readSlice returns the notes oldest first as "- [session] text" lines', async () => {
    const { ops } = setup();
    expect(await ops.appendNotes(RUN, 's_aaaaaaaa' as SessionId, ['Use pnpm, not npm.'])).toBe(1);
    expect(await ops.appendNotes(RUN, 's_bbbbbbbb' as SessionId, ['Planner assumed Node 26.'], 'r-4kx9m2.t1' as TaskId)).toBe(1);
    expect(await ops.readSlice(RUN)).toBe('- [s_aaaaaaaa] Use pnpm, not npm.\n- [s_bbbbbbbb] Planner assumed Node 26.');
  });

  it('readSlice keeps only the last N notes, N from getLastN', async () => {
    const { ops } = setup(1);
    await ops.appendNotes(RUN, 's_aaaaaaaa' as SessionId, ['First note here.', 'Second note here.']);
    expect(await ops.readSlice(RUN)).toBe('- [s_aaaaaaaa] Second note here.');
  });

  it('readSlice gives (none) when N is 0', async () => {
    const { ops } = setup(0);
    await ops.appendNotes(RUN, 's_aaaaaaaa' as SessionId, ['First note here.']);
    expect(await ops.readSlice(RUN)).toBe('(none)');
  });

  it('listNotes returns every valid note with seq, session, task, text and created_at', async () => {
    const { ops } = setup(1);
    await ops.appendNotes(RUN, 's_aaaaaaaa' as SessionId, ['First note here.', 'Second note here.'], 'r-4kx9m2.t2' as TaskId);
    expect(await ops.listNotes(RUN)).toEqual([
      { seq: 1, session_id: 's_aaaaaaaa', task_id: 'r-4kx9m2.t2', text: 'First note here.', created_at: NOW },
      { seq: 2, session_id: 's_aaaaaaaa', task_id: 'r-4kx9m2.t2', text: 'Second note here.', created_at: NOW },
    ]);
  });

  it('reads an existing file and ignores garbage lines', async () => {
    const file = '# Run memory (append-only, one note per line, written by the orchestrator)\n- #1 2026-12-13T10:00:00.000Z s_aaaaaaaa - :: Kept note.\nnot a note\n';
    const { ops } = setup(20, { [FILE]: file });
    expect(await ops.readSlice(RUN)).toBe('- [s_aaaaaaaa] Kept note.');
  });

  it('rejects an invalid session id with invalid_input', async () => {
    const { ops } = setup();
    await expect(ops.appendNotes(RUN, 'nope' as SessionId, ['A real note.'])).rejects.toThrow('invalid_input');
  });

  it('serializes parallel appends of one run through its own mutex', async () => {
    const { ops } = setup();
    const ids = Array.from({ length: 6 }, (_, i) => ('s_aaaaaaa' + 'abcdef'[i]) as SessionId);
    await Promise.all(ids.map((id, i) => ops.appendNotes(RUN, id, [`Parallel note ${i}`])));
    const seqs = (await ops.listNotes(RUN)).map((n) => n.seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
