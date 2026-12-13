import { describe, expect, it } from 'vitest';
import { readMergeJournal } from '../../src/exec/read-merge-journal';
import { writeMergeJournal } from '../../src/exec/write-merge-journal';
import { deleteMergeJournal } from '../../src/exec/delete-merge-journal';
import { makeHarness, RUN, SHA_A, SHA_B, TB } from '../helpers/harness';

const J = '/h/runs/r-4kx9m2/merge-journal.json';
const merging = { v: 1 as const, phase: 'merging' as const, task_branch: TB, pre: SHA_A, started_at: 123 };
const done = { v: 1 as const, phase: 'done' as const, task_branch: TB, pre: SHA_A, sha: SHA_B, finished_at: 456 };

describe('merge journal helpers', () => {
  it('readMergeJournal returns null when the file is missing', async () => {
    const h = makeHarness();
    expect(await readMergeJournal(h.ctx, RUN)).toBeNull();
  });
  it('readMergeJournal parses both journal shapes', async () => {
    expect(await readMergeJournal(makeHarness({ files: { [J]: { data: JSON.stringify(merging) } } }).ctx, RUN)).toEqual(merging);
    expect(await readMergeJournal(makeHarness({ files: { [J]: { data: JSON.stringify(done) } } }).ctx, RUN)).toEqual(done);
  });
  it('readMergeJournal throws journal_inconsistent for bad JSON or a wrong shape', async () => {
    for (const data of ['{not json', '{"v":2,"phase":"merging"}', '{"v":1,"phase":"other"}', '{"v":1,"phase":"merging","task_branch":"x"}', '[]']) {
      const e = await readMergeJournal(makeHarness({ files: { [J]: { data } } }).ctx, RUN).catch((x) => x);
      expect(e.kind).toBe('journal_inconsistent');
    }
  });
  it('writeMergeJournal writes via a .tmp file and a rename, creating the run dir', async () => {
    const h = makeHarness();
    await writeMergeJournal(h.ctx, RUN, merging);
    expect(JSON.parse(h.fs.state.get(J)?.data ?? 'null')).toEqual(merging);
    expect(h.fs.state.has(J + '.tmp')).toBe(false);
    expect(h.fs.mkdirs).toContain('/h/runs/r-4kx9m2');
  });
  it('writeMergeJournal replaces an older journal', async () => {
    const h = makeHarness({ files: { [J]: { data: JSON.stringify(merging) } } });
    await writeMergeJournal(h.ctx, RUN, done);
    expect(JSON.parse(h.fs.state.get(J)?.data ?? 'null')).toEqual(done);
  });
  it('deleteMergeJournal removes the file with force and is safe when missing', async () => {
    const h = makeHarness({ files: { [J]: { data: '{}' } } });
    await deleteMergeJournal(h.ctx, RUN);
    expect(h.fs.state.has(J)).toBe(false);
    await expect(deleteMergeJournal(h.ctx, RUN)).resolves.toBeUndefined();
    expect(h.fs.removed).toEqual([J, J]);
  });
});
