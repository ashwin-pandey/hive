import { describe, expect, it } from 'vitest';
import { discardUntracked } from '../../src/exec/discard-untracked';
import { untrackedFilesArgv } from '../../src/argv/untracked-files-argv';
import { makeHarness, TASK, TW } from '../helpers/harness';

const STATUS = 'status --porcelain=v1';
describe('discardUntracked', () => {
  it('lists untracked files, deletes those not kept, never touches tracked or kept ones', async () => {
    const h = makeHarness({ routes: [{ when: STATUS, reply: { stdout: ' M src/a.ts\0?? tests/probe.test.ts\0?? tests/keep.test.ts\0A  src/new.ts\0?? tests/b.test.ts\0' } }] });
    const removed = await discardUntracked(h.ctx, TASK, ['tests/keep.test.ts']);
    expect(removed).toEqual(['tests/b.test.ts', 'tests/probe.test.ts']);
    expect(h.argvs()).toEqual([untrackedFilesArgv(TW)]);
  });
  it('removes nothing when everything untracked is kept, or there is nothing untracked', async () => {
    const h = makeHarness({ routes: [{ when: STATUS, reply: { stdout: '?? tests/k.test.ts\0' } }] });
    expect(await discardUntracked(h.ctx, TASK, ['tests/k.test.ts'])).toEqual([]);
    expect(await discardUntracked(makeHarness().ctx, TASK, [])).toEqual([]);
  });
  it('ignores a path that would leave the worktree', async () => {
    const h = makeHarness({ routes: [{ when: STATUS, reply: { stdout: '?? ../outside.txt\0?? /abs.txt\0' } }] });
    expect(await discardUntracked(h.ctx, TASK, [])).toEqual([]);
  });
  it('a bad task id is invalid_input', async () => {
    const h = makeHarness();
    expect((await discardUntracked(h.ctx, 'x' as never, []).catch((e) => e)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
