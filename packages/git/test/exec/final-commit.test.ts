import { describe, expect, it } from 'vitest';
import { finalCommit } from '../../src/exec/final-commit';
import { mergeHeadArgv } from '../../src/argv/merge-head-argv';
import { unmergedFilesArgv } from '../../src/argv/unmerged-files-argv';
import { stageAllArgv } from '../../src/argv/stage-all-argv';
import { statusPorcelainArgv } from '../../src/argv/status-porcelain-argv';
import { mergeBaseArgv } from '../../src/argv/merge-base-argv';
import { commitArgv } from '../../src/argv/commit-argv';
import { revParseHeadArgv } from '../../src/argv/rev-parse-head-argv';
import { diffQuietArgv } from '../../src/argv/diff-quiet-argv';
import { makeHarness, ID, R, SHA_B, SHA_C, TASK, TW } from '../helpers/harness';
import type { Route } from '../helpers/route-exec';

const F1: Route = { when: 'rev-parse -q --verify MERGE_HEAD', reply: { exitCode: 1 } };
const F1yes: Route = { when: 'rev-parse -q --verify MERGE_HEAD', reply: { exitCode: 0 } };
const E2: Route = { when: 'merge-base HEAD', reply: { stdout: SHA_C + '\n' } };
const dirty: Route = { when: 'status --porcelain', reply: { stdout: ' M a.txt\0' } };
const clean: Route = { when: 'status --porcelain', reply: { stdout: '' } };
const head = (sha: string): Route => ({ when: 'rev-parse HEAD', reply: { stdout: sha + '\n' } });
const E5: (code: number) => Route = (code) => ({ when: 'diff --quiet', reply: { exitCode: code } });
const MSG = 'r-4kx9m2.t3: Add handler';

const pre = [mergeHeadArgv(TW), stageAllArgv(TW), statusPorcelainArgv(TW), mergeHeadArgv(TW), mergeBaseArgv(TW, R)];

describe('finalCommit', () => {
  it('commits changes once and reports sha and empty:false', async () => {
    const h = makeHarness({ routes: [F1, dirty, E2, head(SHA_B), E5(1)] });
    expect(await finalCommit(h.ctx, TASK, MSG, false)).toEqual({ sha: SHA_B, empty: false });
    expect(h.argvs()).toEqual([...pre, commitArgv(TW, ID, MSG, false), revParseHeadArgv(TW), diffQuietArgv(TW, SHA_C)]);
    expect(h.faults).toEqual(['finalCommit.afterAdd', 'finalCommit.afterCommit']);
  });
  it('a clean tree with allowEmpty false makes no commit and reports empty:true', async () => {
    const h = makeHarness({ routes: [F1, clean, E2, head(SHA_C), E5(0)] });
    expect(await finalCommit(h.ctx, TASK, MSG, false)).toEqual({ sha: SHA_C, empty: true });
    expect(h.argvs()).toEqual([...pre, revParseHeadArgv(TW), revParseHeadArgv(TW), diffQuietArgv(TW, SHA_C)]);
  });
  it('a clean tree with allowEmpty true and HEAD at the merge base makes one empty commit', async () => {
    const h = makeHarness({ routes: [F1, clean, E2, head(SHA_C), E5(0)] });
    await finalCommit(h.ctx, TASK, MSG, true);
    expect(h.argvs()).toEqual([...pre, revParseHeadArgv(TW), commitArgv(TW, ID, MSG, true), revParseHeadArgv(TW), diffQuietArgv(TW, SHA_C)]);
  });
  it('a clean tree with allowEmpty true but HEAD past the merge base makes no commit and reports empty:false when trees differ', async () => {
    const h = makeHarness({ routes: [F1, clean, E2, head(SHA_B), E5(1)] });
    expect(await finalCommit(h.ctx, TASK, MSG, true)).toEqual({ sha: SHA_B, empty: false });
    expect(h.argvs()).toEqual([...pre, revParseHeadArgv(TW), revParseHeadArgv(TW), diffQuietArgv(TW, SHA_C)]);
  });
  it('unresolved conflict markers in an unmerged file throw unresolved_conflict with the path', async () => {
    const rec = (stage: number) => `100644 ${'a'.repeat(40)} ${stage}\tsrc/x.ts\0`;
    const h = makeHarness({
      routes: [F1yes, { when: 'ls-files -u', reply: { stdout: rec(1) + rec(2) + rec(3) } }],
      files: { [TW + '/src/x.ts']: { data: 'a\n<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> orch/r-4kx9m2/run\n' } },
    });
    const e = await finalCommit(h.ctx, TASK, MSG, false).catch((x) => x);
    expect(e.kind).toBe('unresolved_conflict');
    expect(e.paths).toEqual(['src/x.ts']);
    expect(h.argvs()).toEqual([mergeHeadArgv(TW), unmergedFilesArgv(TW)]);
  });
  it('a merge in progress whose files are clean continues to add and commit', async () => {
    const h = makeHarness({
      routes: [F1yes, { when: 'ls-files -u', reply: { stdout: `100644 ${'a'.repeat(40)} 2\tsrc/x.ts\0` } }, dirty, E2, head(SHA_B), E5(1)],
      files: { [TW + '/src/x.ts']: { data: 'resolved\n=======\nfine\n' } },
    });
    expect(await finalCommit(h.ctx, TASK, MSG, false)).toEqual({ sha: SHA_B, empty: false });
    expect(h.argvs()).toEqual([mergeHeadArgv(TW), unmergedFilesArgv(TW), stageAllArgv(TW), statusPorcelainArgv(TW), mergeHeadArgv(TW), mergeBaseArgv(TW, R),
      commitArgv(TW, ID, MSG, false), revParseHeadArgv(TW), diffQuietArgv(TW, SHA_C)]);
  });
  it('a crash after add rejects with only F1 and add run; a crash after commit has already committed', async () => {
    const h1 = makeHarness({ routes: [F1, dirty, E2], crashAt: 'finalCommit.afterAdd' });
    await expect(finalCommit(h1.ctx, TASK, MSG, false)).rejects.toThrow('CRASH:finalCommit.afterAdd');
    expect(h1.argvs()).toEqual([mergeHeadArgv(TW), stageAllArgv(TW)]);
    const h2 = makeHarness({ routes: [F1, dirty, E2], crashAt: 'finalCommit.afterCommit' });
    await expect(finalCommit(h2.ctx, TASK, MSG, false)).rejects.toThrow('CRASH:finalCommit.afterCommit');
    expect(h2.argvs()).toContainEqual(commitArgv(TW, ID, MSG, false));
  });
  it('rejects an empty message, a message over 2000 chars, or one with NUL, running nothing', async () => {
    const h = makeHarness();
    for (const m of ['', 'x'.repeat(2001), 'a\u0000b']) expect((await finalCommit(h.ctx, TASK, m, false).catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
