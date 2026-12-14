import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun } from '../../src/testing/seed';
import { readRepoInfo } from '../../src/prompt-vars/read-repo-info';
import { BOOTSTRAP_FAST_TEST, isBootstrapFastTest, isNewProject, resolveFastTest } from '../../src/prompt-vars/resolve-fast-test';

const MIRROR = '/mirror.git';
const REF = 'refs/remotes/origin/main';
function world() {
  const env = createTestEnv();
  const run = seedRun(env.db, { state: 'planning', fast_test: null });
  env.exec.on((a) => a.includes('ls-tree'), { stdout: 'package.json\nsrc/b.ts\nnode_modules/x/index.js\n.git/config\ndist/a.js\nbuild/b.js\n.orch/out/result.json\nREADME.md\nsrc/a.ts\n' });
  env.exec.on((a) => a.includes('show') && a.includes(`${REF}:README.md`), { stdout: '# Readme\n' });
  env.exec.on((a) => a.includes('show') && a.includes(`${REF}:package.json`), { stdout: '{"scripts":{"test":"vitest run"}}' });
  env.exec.on((a) => a.includes('show'), { exitCode: 128, stderr: 'fatal: path not in tree' });
  return { env, run };
}
describe('readRepoInfo', () => {
  it('lists the sorted repo files without excluded prefixes, reads README and package.json from the mirror', async () => {
    const { env, run } = world();
    const info = await readRepoInfo(env.ctx, run);
    expect(info.files).toEqual(['README.md', 'package.json', 'src/a.ts', 'src/b.ts']);
    expect(info.readme).toBe('# Readme\n');
    expect(info.package_json).toEqual({ scripts: { test: 'vitest run' } });
    expect(env.git.callsOf('ensureBare')[0]!.args).toEqual(['acme/app']);
    expect(env.exec.calls[0]!.argv).toEqual(['git', '-C', MIRROR, 'ls-tree', '-r', '--name-only', REF]);
    expect(env.exec.calls[1]!.argv).toEqual(['git', '-C', MIRROR, 'show', `${REF}:README.md`]);
  });
  it('falls back to README then readme.md and returns null for a missing readme or an invalid package.json', async () => {
    const { env, run } = world();
    env.exec.calls.length = 0;
    const e2 = createTestEnv();
    e2.exec.on((a) => a.includes('ls-tree'), { stdout: 'readme.md\npackage.json\n' });
    e2.exec.on((a) => a.includes(`${REF}:readme.md`), { stdout: 'lower' });
    e2.exec.on((a) => a.includes(`${REF}:package.json`), { stdout: 'not json' });
    e2.exec.on((a) => a.includes('show'), { exitCode: 128 });
    const info = await readRepoInfo(e2.ctx, run);
    expect(info.readme).toBe('lower');
    expect(info.package_json).toBeNull();
    const e3 = createTestEnv();
    e3.exec.on((a) => a.includes('ls-tree'), { stdout: '' });
    e3.exec.on((a) => a.includes('show'), { exitCode: 128 });
    const none = await readRepoInfo(e3.ctx, run);
    expect(none).toEqual({ files: [], readme: null, package_json: null });
  });
  it('throws when ls-tree fails', async () => {
    const { run } = world();
    const e = createTestEnv();
    e.exec.on((a) => a.includes('ls-tree'), { exitCode: 128, stderr: 'fatal: bad ref' });
    await expect(readRepoInfo(e.ctx, run)).rejects.toThrow('git ls-tree failed: fatal: bad ref');
  });
});
describe('resolveFastTest', () => {
  const info = { files: ['package.json', 'pnpm-lock.yaml'], readme: null, package_json: { scripts: { test: 'vitest run' } } };
  it('prefers repo_policy.test_argv, then the fast_test setting, then detection', () => {
    const env = createTestEnv();
    const run = seedRun(env.db, { fast_test: null });
    expect(resolveFastTest(env.ctx, run, info)).toEqual({ ok: true, argv: ['pnpm', 'test'], source: expect.any(String) });
    env.db.tables.settings.fast_test = ['make', 'check'];
    expect(resolveFastTest(env.ctx, run, info)).toMatchObject({ ok: true, argv: ['make', 'check'], source: 'setting' });
    env.db.tables.repoPolicies.set('acme/app', { repo: 'acme/app', require_ticket: false, test_argv: ['npm', 'run', 'ci'], updated_at: 1 });
    expect(resolveFastTest(env.ctx, run, info)).toMatchObject({ ok: true, argv: ['npm', 'run', 'ci'], source: 'repo_policy' });
  });
  it('a repo policy without test_argv is skipped; detection failure returns the exact core error', () => {
    const env = createTestEnv();
    const run = seedRun(env.db, { fast_test: null });
    env.db.tables.repoPolicies.set('acme/app', { repo: 'acme/app', require_ticket: true, test_argv: null, updated_at: 1 });
    const r = resolveFastTest(env.ctx, run, { files: ['README.md', 'src/app.js'], readme: null, package_json: null });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/^No test command found\. Looked for:/);
  });
  it('an empty repository or one with only docs gets the placeholder fast test', () => {
    const env = createTestEnv();
    const run = seedRun(env.db, { fast_test: null });
    for (const files of [[], ['README.md'], ['README.md', 'LICENSE', '.gitignore', 'docs/notes.md']]) {
      expect(resolveFastTest(env.ctx, run, { files, readme: null, package_json: null })).toEqual({ ok: true, argv: BOOTSTRAP_FAST_TEST, source: 'bootstrap' });
    }
  });
  it('isNewProject is false as soon as there is source or a manifest; isBootstrapFastTest matches only the placeholder', () => {
    expect(isNewProject(['README.md', 'src/main.py'])).toBe(false);
    expect(isNewProject(['package.json'])).toBe(false);
    expect(isNewProject([])).toBe(true);
    expect(isBootstrapFastTest(BOOTSTRAP_FAST_TEST)).toBe(true);
    expect(isBootstrapFastTest(['git', 'diff'])).toBe(false);
    expect(isBootstrapFastTest(null)).toBe(false);
  });
});
