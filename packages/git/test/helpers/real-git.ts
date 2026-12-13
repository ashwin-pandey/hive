import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Exec, ExecOptions, GitFaultPoint, GitOps, GitOpsDeps } from '@orch/core/ports';
import type { RunId, TaskId } from '@orch/core/types';
import { createGitOps } from '../../src/exec/create-git-ops';
import { createNodeExec } from '../../src/exec/node-exec';
import { createNodeFs } from '../../src/exec/node-fs';

/** Thrown by `fault` to simulate a process crash right after a named step. */
export class CrashSignal extends Error {}

export const RUN: RunId = 'r-4kx9m2';
export const RUN_BRANCH = `orch/${RUN}/run`;
export const taskId = (n: number): TaskId => `${RUN}.t${n}`;
export const taskBranch = (n: number): string => `orch/${RUN}/t${n}`;

const GIT_ENV = (home: string): Record<string, string> => ({
  PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
  GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com', GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
  GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C',
});

const GH_SCRIPT = `#!/bin/sh
d="$(dirname "$0")/state"
for a in "$@"; do printf '%s\\t' "$a" >> "$d/calls.log"; done
printf '\\n' >> "$d/calls.log"
case "$1 $2" in
  "pr list") cat "$d/list.json" ;;
  "pr create")
    if [ -f "$d/create-fail-once.txt" ]; then cat "$d/create-fail-once.txt" >&2; rm "$d/create-fail-once.txt"; exit 1; fi
    cat "$d/create.txt" ;;
  "auth status") echo "Logged in to github.com account test"; exit 0 ;;
  *) echo "unexpected gh call: $*" >&2; exit 2 ;;
esac
`;

export interface RealGit {
  base: string; home: string; binDir: string; mirror: string; mergeWorktree: string; ops: GitOps;
  origin: { dir: string; url: string; sha(branch?: string): Promise<string>; advance(path: string, content: string, message: string): Promise<string> };
  /** Every argv the GitOps ran through the Exec port, in order. */
  calls: string[][];
  sleeps: number[];
  gh: { calls(): string[][]; setList(json: string): void; setCreate(url: string, failOnceWith?: string): void };
  worktree(n: number): string;
  /** Arms one crash: the next time GitOps reaches `point`, `fault` throws CrashSignal (once). */
  crashAt(point: GitFaultPoint): void;
  /** Simulates a process restart: a fresh GitOps over the same ORCH_HOME and the same origin; `ops` is replaced. */
  restart(): GitOps;
  /** Runs real git (isolated config) and returns trimmed stdout; throws on a non-zero exit. */
  git(args: string[], cwd?: string): Promise<string>;
  /** Like `git` but never throws: returns the exit code and both streams. */
  gitTry(args: string[], cwd?: string): Promise<{ code: number | null; stdout: string; stderr: string }>;
  /** `git add -A` and `git commit -m message` in `cwd` as the test user; returns the new HEAD sha. */
  commit(cwd: string, message: string): Promise<string>;
  /** ensureBare + fetchBase + createRunBranch for RUN; returns the base sha. */
  prepare(): Promise<string>;
  /** addWorktree for task n from the run branch; returns the path. */
  addTask(n: number): Promise<string>;
  cleanup(): void;
}

export async function makeRealGit(o: { fastTestTimeoutMs?: number } = {}): Promise<RealGit> {
  const base = mkdtempSync(join(tmpdir(), 'orch-real-git-'));
  const home = join(base, 'home');
  const userHome = join(base, 'userhome');
  const originDir = join(base, 'origin.git');
  const binDir = join(base, 'bin');
  for (const d of [home, userHome, binDir, join(binDir, 'state')]) mkdirSync(d, { recursive: true });
  const real = createNodeExec();
  const git = async (args: string[], cwd?: string): Promise<string> => {
    const r = await real.run(['git', ...args], { env: GIT_ENV(userHome), ...(cwd ? { cwd } : {}) });
    if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
    return r.stdout.trim();
  };
  // Bare origin with main holding a.txt, src/x.ts and package.json.
  await git(['init', '--bare', '-b', 'main', originDir]);
  const seed = join(base, 'origin-work');
  await git(['clone', originDir, seed]);
  mkdirSync(join(seed, 'src'), { recursive: true });
  writeFileSync(join(seed, 'a.txt'), 'a\n');
  writeFileSync(join(seed, 'src/x.ts'), 'export const x = 1;\n');
  writeFileSync(join(seed, 'package.json'), '{"name":"demo","scripts":{"test":"echo ok"}}\n');
  await git(['add', '-A'], seed);
  await git(['commit', '-m', 'seed'], seed);
  await git(['branch', '-M', 'main'], seed);
  await git(['push', 'origin', 'main'], seed);
  // Fake gh on PATH.
  writeFileSync(join(binDir, 'gh'), GH_SCRIPT);
  chmodSync(join(binDir, 'gh'), 0o755);
  const state = join(binDir, 'state');
  writeFileSync(join(state, 'list.json'), '[]');
  writeFileSync(join(state, 'create.txt'), 'https://github.com/o/n/pull/1\n');
  writeFileSync(join(state, 'calls.log'), '');

  const calls: string[][] = [];
  const sleeps: number[] = [];
  const spy: Exec = { run: (argv, opts?: ExecOptions) => { calls.push([...argv]); return real.run(argv, opts); } };
  let armed: GitFaultPoint | null = null;
  const deps: GitOpsDeps = {
    exec: spy, fs: createNodeFs(), clock: { now: () => Date.now(), mono: () => performance.now() }, home,
    processEnv: { PATH: `${binDir}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: userHome, USER: 'tester', TMPDIR: tmpdir() },
    extraPath: [], execDir: join(process.execPath, '..'),
    getRunInfo: async () => ({ repo: 'o/n', base_branch: 'main' }),
    getSettings: async () => ({ git_user_name: 'Orch Bot', git_user_email: 'orch@example.com' }),
    remoteUrl: () => 'file://' + originDir,
    fault: (p) => { if (armed === p) { armed = null; throw new CrashSignal('crash at ' + p); } },
    sleep: async (ms) => { sleeps.push(ms); },
    ...(o.fastTestTimeoutMs !== undefined ? { fastTestTimeoutMs: o.fastTestTimeoutMs } : {}),
  };
  const h: RealGit = {
    base, home, binDir, mirror: join(home, 'mirrors', 'o__n.git'), mergeWorktree: join(home, 'work', RUN, 'merge'), ops: createGitOps(deps),
    origin: {
      dir: originDir, url: 'file://' + originDir,
      sha: (branch = 'main') => git(['--git-dir', originDir, 'rev-parse', `refs/heads/${branch}`]),
      advance: async (path, content, message) => {
        await git(['pull', '--ff-only', 'origin', 'main'], seed);
        mkdirSync(join(seed, path, '..'), { recursive: true });
        writeFileSync(join(seed, path), content);
        await git(['add', '-A'], seed);
        await git(['commit', '-m', message], seed);
        await git(['push', 'origin', 'main'], seed);
        return git(['rev-parse', 'HEAD'], seed);
      },
    },
    calls, sleeps,
    gh: {
      calls: () => readFileSync(join(state, 'calls.log'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t').slice(0, -1)),
      setList: (json) => writeFileSync(join(state, 'list.json'), json),
      setCreate: (url, failOnceWith) => {
        writeFileSync(join(state, 'create.txt'), url + '\n');
        if (failOnceWith !== undefined) writeFileSync(join(state, 'create-fail-once.txt'), failOnceWith + '\n');
      },
    },
    worktree: (n) => join(home, 'work', RUN, taskId(n)),
    crashAt: (point) => { armed = point; },
    restart: () => { armed = null; h.ops = createGitOps(deps); return h.ops; },
    git,
    gitTry: async (args, cwd) => {
      const r = await real.run(['git', ...args], { env: GIT_ENV(userHome), ...(cwd ? { cwd } : {}) });
      return { code: r.exitCode, stdout: r.stdout.trim(), stderr: r.stderr.trim() };
    },
    commit: async (cwd, message) => {
      await git(['add', '-A'], cwd);
      await git(['commit', '--allow-empty', '-m', message], cwd);
      return git(['rev-parse', 'HEAD'], cwd);
    },
    prepare: async () => {
      await h.ops.ensureBare('o/n');
      const { sha } = await h.ops.fetchBase('o/n', 'main');
      await h.ops.createRunBranch(RUN, sha);
      return sha;
    },
    addTask: async (n) => (await h.ops.addWorktree(taskId(n), taskBranch(n), RUN_BRANCH)).path,
    cleanup: () => { if (existsSync(base)) rmSync(base, { recursive: true, force: true }); },
  };
  return h;
}
