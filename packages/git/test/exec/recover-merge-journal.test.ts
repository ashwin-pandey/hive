import { describe, expect, it } from 'vitest';
import { recoverMergeJournal } from '../../src/exec/recover-merge-journal';
import { revParseHeadArgv } from '../../src/argv/rev-parse-head-argv';
import { isAncestorArgv } from '../../src/argv/is-ancestor-argv';
import { resetHardArgv } from '../../src/argv/reset-hard-argv';
import { cleanUntrackedArgv } from '../../src/argv/clean-untracked-argv';
import { makeHarness, M, MW, RUN, SHA_A, SHA_B, TB } from '../helpers/harness';

const J = '/h/runs/r-4kx9m2/merge-journal.json';
const merging = JSON.stringify({ v: 1, phase: 'merging', task_branch: TB, pre: SHA_A, started_at: 1 });
const done = JSON.stringify({ v: 1, phase: 'done', task_branch: TB, pre: SHA_A, sha: SHA_B, finished_at: 2 });
const tip = (sha: string) => ({ when: 'rev-parse HEAD', reply: { stdout: sha + '\n' } });

describe('recoverMergeJournal', () => {
  it('does nothing without a journal', async () => {
    const h = makeHarness();
    await recoverMergeJournal(h.ctx, RUN);
    expect(h.rx.calls).toHaveLength(0);
  });
  it('a done journal is only deleted, never rolled back', async () => {
    const h = makeHarness({ files: { [J]: { data: done } } });
    await recoverMergeJournal(h.ctx, RUN);
    expect(h.rx.calls).toHaveLength(0);
    expect(h.fs.state.has(J)).toBe(false);
  });
  it('merging with tip equal to pre: clean untracked files and delete the journal', async () => {
    const h = makeHarness({ files: { [J]: { data: merging } }, routes: [tip(SHA_A)] });
    await recoverMergeJournal(h.ctx, RUN);
    expect(h.argvs()).toEqual([revParseHeadArgv(MW), cleanUntrackedArgv(MW)]);
    expect(h.fs.state.has(J)).toBe(false);
  });
  it('merging with a tip that descends from pre: reset --hard pre, clean, delete', async () => {
    const h = makeHarness({ files: { [J]: { data: merging } }, routes: [tip(SHA_B)] });
    await recoverMergeJournal(h.ctx, RUN);
    expect(h.argvs()).toEqual([revParseHeadArgv(MW), isAncestorArgv(M, SHA_A, SHA_B), resetHardArgv(MW, SHA_A), cleanUntrackedArgv(MW)]);
    expect(h.fs.state.has(J)).toBe(false);
  });
  it('merging with a tip that does not descend from pre throws journal_inconsistent and keeps the journal', async () => {
    const h = makeHarness({ files: { [J]: { data: merging } }, routes: [tip(SHA_B), { when: 'merge-base --is-ancestor', reply: { exitCode: 1 } }] });
    const e = await recoverMergeJournal(h.ctx, RUN).catch((x) => x);
    expect(e.kind).toBe('journal_inconsistent');
    expect(h.argvs()).toHaveLength(2);
    expect(h.fs.state.has(J)).toBe(true);
  });
});
