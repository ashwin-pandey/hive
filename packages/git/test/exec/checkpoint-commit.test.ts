import { describe, expect, it } from 'vitest';
import { checkpointCommit } from '../../src/exec/checkpoint-commit';
import { unmergedFilesArgv } from '../../src/argv/unmerged-files-argv';
import { stageAllArgv } from '../../src/argv/stage-all-argv';
import { statusPorcelainArgv } from '../../src/argv/status-porcelain-argv';
import { mergeHeadArgv } from '../../src/argv/merge-head-argv';
import { commitArgv } from '../../src/argv/commit-argv';
import { revParseHeadArgv } from '../../src/argv/rev-parse-head-argv';
import { makeHarness, ID, SHA_B, TASK, TW } from '../helpers/harness';
import type { Route } from '../helpers/route-exec';

const F1no: Route = { when: 'rev-parse -q --verify MERGE_HEAD', reply: { exitCode: 1 } };
const dirty: Route = { when: 'status --porcelain', reply: { stdout: ' M a.txt\0' } };
const clean: Route = { when: 'status --porcelain', reply: { stdout: '' } };
const head: Route = { when: 'rev-parse HEAD', reply: { stdout: SHA_B + '\n' } };
const front = [unmergedFilesArgv(TW), stageAllArgv(TW), statusPorcelainArgv(TW), mergeHeadArgv(TW)];

describe('checkpointCommit', () => {
  it('commits a dirty tree with the message "checkpoint: limit hit"', async () => {
    const h = makeHarness({ routes: [F1no, dirty, head] });
    expect(await checkpointCommit(h.ctx, TASK)).toEqual({ sha: SHA_B });
    expect(h.argvs()).toEqual([...front, commitArgv(TW, ID, 'checkpoint: limit hit', false), revParseHeadArgv(TW)]);
    expect(h.faults).toEqual(['checkpoint.afterAdd']);
  });
  it('a clean tree with no merge gives {sha:null} and no commit', async () => {
    const h = makeHarness({ routes: [F1no, clean] });
    expect(await checkpointCommit(h.ctx, TASK)).toEqual({ sha: null });
    expect(h.argvs()).toEqual(front);
  });
  it('unmerged paths mean {sha:null} straight away (nothing is staged)', async () => {
    const h = makeHarness({ routes: [{ when: 'ls-files -u', reply: { stdout: `100644 ${'a'.repeat(40)} 1\tx.ts\0` } }] });
    expect(await checkpointCommit(h.ctx, TASK)).toEqual({ sha: null });
    expect(h.argvs()).toEqual([unmergedFilesArgv(TW)]);
    expect(h.faults).toEqual([]);
  });
  it('a clean status but a merge in progress still commits', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse -q --verify MERGE_HEAD', reply: { exitCode: 0 } }, clean, head] });
    expect(await checkpointCommit(h.ctx, TASK)).toEqual({ sha: SHA_B });
  });
  it('a crash after add rejects, a rerun commits', async () => {
    const h = makeHarness({ routes: [F1no, dirty, head], crashAt: 'checkpoint.afterAdd' });
    await expect(checkpointCommit(h.ctx, TASK)).rejects.toThrow('CRASH:checkpoint.afterAdd');
    await expect(checkpointCommit(h.ctx, TASK)).resolves.toEqual({ sha: SHA_B });
  });
});
