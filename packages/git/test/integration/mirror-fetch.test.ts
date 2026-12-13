import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CrashSignal, RUN, makeRealGit, type RealGit } from '../helpers/real-git';

let h: RealGit;
beforeEach(async () => { h = await makeRealGit(); });
afterEach(() => { h.cleanup(); });

const config = (): Promise<string> => h.git(['--git-dir', h.mirror, 'config', '--local', '--list']);
const exclude = (): string[] => readFileSync(join(h.mirror, 'info/exclude'), 'utf8').split('\n').filter((l) => l !== '' && !l.startsWith('#'));

describe('ensureBare (git-spec 10 items 1 to 4)', () => {
  it('1: creates a bare repo with remote origin, no fetch refspec, exclude holds exactly .orch/ and .claude/', async () => {
    const r = await h.ops.ensureBare('o/n');
    expect(r.mirrorPath).toBe(h.mirror);
    expect(await h.git(['--git-dir', h.mirror, 'rev-parse', '--is-bare-repository'])).toBe('true');
    const cfg = (await config()).split('\n');
    expect(cfg).toContain('remote.origin.url=' + h.origin.url);
    expect(cfg.some((l) => l.startsWith('remote.origin.fetch'))).toBe(false);
    expect(exclude()).toEqual(['.orch/', '.claude/']);
  });

  it('2: a second call changes nothing', async () => {
    await h.ops.ensureBare('o/n');
    const before = { cfg: await config(), ex: readFileSync(join(h.mirror, 'info/exclude'), 'utf8') };
    await h.ops.ensureBare('o/n');
    expect(await config()).toBe(before.cfg);
    expect(readFileSync(join(h.mirror, 'info/exclude'), 'utf8')).toBe(before.ex);
    expect(exclude()).toEqual(['.orch/', '.claude/']);
  });

  it.each(['ensureBare.afterInit', 'ensureBare.afterRemote'] as const)('3: crash at %s, restart, ensureBare succeeds', async (point) => {
    h.crashAt(point);
    await expect(h.ops.ensureBare('o/n')).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    await h.ops.ensureBare('o/n');
    expect((await config()).split('\n')).toContain('remote.origin.url=' + h.origin.url);
    expect(exclude()).toEqual(['.orch/', '.claude/']);
  });

  it('4: a directory with garbage (no HEAD) is removed and recreated as a valid bare repo', async () => {
    mkdirSync(h.mirror, { recursive: true });
    writeFileSync(join(h.mirror, 'junk.txt'), 'garbage');
    await h.ops.ensureBare('o/n');
    expect(existsSync(join(h.mirror, 'junk.txt'))).toBe(false);
    expect(await h.git(['--git-dir', h.mirror, 'rev-parse', '--is-bare-repository'])).toBe('true');
  });
});

describe('fetchBase (git-spec 10 items 5 to 7)', () => {
  it('5: returns the sha of origin main and the new sha after origin advances', async () => {
    await h.ops.ensureBare('o/n');
    const first = await h.ops.fetchBase('o/n', 'main');
    expect(first.sha).toBe(await h.origin.sha());
    const next = await h.origin.advance('b.txt', 'b\n', 'advance');
    expect((await h.ops.fetchBase('o/n', 'main')).sha).toBe(next);
    expect(next).not.toBe(first.sha);
  });

  it('6: a missing branch is ref_missing; names with a space or a leading dash are invalid_input', async () => {
    await h.ops.ensureBare('o/n');
    await expect(h.ops.fetchBase('o/n', 'nope')).rejects.toMatchObject({ kind: 'ref_missing' });
    await expect(h.ops.fetchBase('o/n', 'a b')).rejects.toMatchObject({ kind: 'invalid_input' });
    await expect(h.ops.fetchBase('o/n', '-x')).rejects.toMatchObject({ kind: 'invalid_input' });
  });

  it('7: unpushed orch branches survive fetchBase and the fetch argv has the exact refspec and no --prune', async () => {
    const sha = await h.prepare();
    await h.addTask(1);
    const refs = async (): Promise<string> => h.git(['--git-dir', h.mirror, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads/orch']);
    const before = await refs();
    expect(before).toContain(`refs/heads/orch/${RUN}/run ${sha}`);
    expect(before).toContain(`refs/heads/orch/${RUN}/t1 `);
    await h.origin.advance('c.txt', 'c\n', 'advance again');
    h.calls.length = 0;
    await h.ops.fetchBase('o/n', 'main');
    expect(await refs()).toBe(before);
    const fetches = h.calls.filter((c) => c.includes('fetch'));
    expect(fetches.length).toBeGreaterThan(0);
    for (const c of fetches) expect(c).not.toContain('--prune');
    expect(fetches.some((c) => c.includes('+refs/heads/main:refs/remotes/origin/main'))).toBe(true);
  });
});
