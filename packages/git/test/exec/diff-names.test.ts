import { describe, expect, it } from 'vitest';
import { diffNames } from '../../src/exec/diff-names';
import { diffStatusSince } from '../../src/exec/diff-status-since';
import { statusPorcelainArgv } from '../../src/argv/status-porcelain-argv';
import { mergeBaseArgv } from '../../src/argv/merge-base-argv';
import { diffNamesArgv } from '../../src/argv/diff-names-argv';
import { qaAddedNamesArgv, parseQaAddedNames } from '../../src/argv/qa-added-names-argv';
import { diffNameStatusArgv } from '../../src/argv/diff-name-status-argv';
import { makeHarness, R, SHA_B, SHA_C, TASK, TW } from '../helpers/harness';

const STATUS = 'status --porcelain';
const MB = 'merge-base HEAD';

describe('diffNames', () => {
  it('runs status, merge-base, diff and returns sorted unique paths (byte order)', async () => {
    const h = makeHarness({ routes: [
      { when: STATUS, reply: { stdout: '' } },
      { when: MB, reply: { stdout: SHA_C + '\n' } },
      { when: 'diff --name-only', reply: { stdout: 'src/b.ts\0a.txt\0src/b.ts\0B.ts\0' } },
    ] });
    expect(await diffNames(h.ctx, TASK)).toEqual(['B.ts', 'a.txt', 'src/b.ts']);
    expect(h.argvs()).toEqual([statusPorcelainArgv(TW), mergeBaseArgv(TW, R), diffNamesArgv(TW, SHA_C), qaAddedNamesArgv(TW, SHA_C)]);
  });
  it('leaves out files added by QA commits, but keeps a QA-named file the builder also added in its own commit', async () => {
    const log = '\x01qa: add tests for t3\0\ntests/qa-probe.test.ts\0\x01t3: Build page\0\nsrc/page.ts\0tests/page.test.ts\0';
    const h = makeHarness({ routes: [
      { when: MB, reply: { stdout: SHA_C } },
      { when: 'diff --name-only', reply: { stdout: 'src/page.ts\0tests/page.test.ts\0tests/qa-probe.test.ts\0' } },
      { when: 'log -z', reply: { stdout: log } },
    ] });
    expect(await diffNames(h.ctx, TASK)).toEqual(['src/page.ts', 'tests/page.test.ts']);
  });
});

describe('parseQaAddedNames', () => {
  it('collects paths only from commits whose subject is the QA gate subject', () => {
    const out = '\x01qa: add tests for t12\0\na.test.ts\0b.test.ts\0\x01t12: x\0\nsrc/x.ts\0\x01qa: add tests for t12 more\0\nc.ts\0\x01qa: add tests for t5\0';
    expect([...parseQaAddedNames(out)].sort()).toEqual(['a.test.ts', 'b.test.ts']);
  });
  it('empty output gives an empty set', () => {
    expect(parseQaAddedNames('').size).toBe(0);
  });
  it('lists both paths of a rename (old and new)', async () => {
    const h = makeHarness({ routes: [{ when: MB, reply: { stdout: SHA_C } }, { when: 'diff --name-only', reply: { stdout: 'new.ts\0old.ts\0' } }] });
    expect(await diffNames(h.ctx, TASK)).toEqual(['new.ts', 'old.ts']);
  });
  it('an empty diff gives []', async () => {
    const h = makeHarness({ routes: [{ when: MB, reply: { stdout: SHA_C } }] });
    expect(await diffNames(h.ctx, TASK)).toEqual([]);
  });
  it('a dirty worktree throws dirty_worktree after one command', async () => {
    const h = makeHarness({ routes: [{ when: STATUS, reply: { stdout: ' M a.txt\0' } }] });
    expect((await diffNames(h.ctx, TASK).catch((x) => x)).kind).toBe('dirty_worktree');
    expect(h.argvs()).toHaveLength(1);
  });
  it('merge-base exit 1 throws no_merge_base', async () => {
    const h = makeHarness({ routes: [{ when: MB, reply: { exitCode: 1 } }] });
    expect((await diffNames(h.ctx, TASK).catch((x) => x)).kind).toBe('no_merge_base');
    expect(h.argvs()).toHaveLength(2);
  });
  it('a bad task id is invalid_input', async () => {
    const h = makeHarness();
    expect((await diffNames(h.ctx, 'x' as never).catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});

describe('diffStatusSince', () => {
  it('parses status and path pairs in order', async () => {
    const h = makeHarness({ routes: [{ when: 'diff --name-status', reply: { stdout: 'A\0src/new.ts\0M\0a.txt\0D\0old.txt\0' } }] });
    expect(await diffStatusSince(h.ctx, TASK, SHA_B)).toEqual([
      { status: 'A', path: 'src/new.ts' }, { status: 'M', path: 'a.txt' }, { status: 'D', path: 'old.txt' },
    ]);
    expect(h.argvs()).toEqual([diffNameStatusArgv(TW, SHA_B)]);
  });
  it('empty output gives []', async () => {
    const h = makeHarness();
    expect(await diffStatusSince(h.ctx, TASK, SHA_B)).toEqual([]);
  });
  it('a sha that is not 40 hex is invalid_input', async () => {
    const h = makeHarness();
    expect((await diffStatusSince(h.ctx, TASK, 'HEAD~1').catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
