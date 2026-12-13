import type { GitFaultPoint, GitOpsDeps } from '@orch/core/ports';
import { createGitContext } from '../../src/exec/create-git-context';
import { makeMemFs } from './fake-exec';
import { makeRouteExec, type Route } from './route-exec';

export const HOME = '/h';
export const RUN = 'r-4kx9m2';
export const TASK = 'r-4kx9m2.t3';
export const M = '/h/mirrors/o__n.git';
export const MW = '/h/work/r-4kx9m2/merge';
export const PW = '/h/work/r-4kx9m2/plan';
export const TW = '/h/work/r-4kx9m2/r-4kx9m2.t3';
export const R = 'orch/r-4kx9m2/run';
export const TB = 'orch/r-4kx9m2/t3';
export const URL = 'https://github.com/o/n.git';
export const SHA_A = 'a'.repeat(40);
export const SHA_B = 'b'.repeat(40);
export const SHA_C = 'c'.repeat(40);
export const ID = { name: 'Orch', email: 'orch@example.com' };

export interface HarnessOptions {
  routes?: Route[];
  files?: Record<string, { data?: string; mtimeMs?: number }>;
  crashAt?: GitFaultPoint;
  nowMs?: number;
  fastTestTimeoutMs?: number;
}

/** A GitContext over a routed fake Exec and an in-memory Fs. `crashAt` makes that fault point throw once. */
export function makeHarness(o: HarnessOptions = {}) {
  const rx = makeRouteExec(o.routes ?? []);
  const fs = makeMemFs(o.files ?? {});
  const sleeps: number[] = [];
  const faults: string[] = [];
  let crash: GitFaultPoint | undefined = o.crashAt;
  const now = o.nowMs ?? 1_000_000;
  const deps: GitOpsDeps = {
    exec: rx.exec,
    fs,
    clock: { now: () => now, mono: () => 0 },
    home: HOME,
    processEnv: { PATH: '/x', HOME: '/Users/a' },
    extraPath: [],
    execDir: '/n/bin',
    getRunInfo: async () => ({ repo: 'o/n', base_branch: 'main' }),
    getSettings: async () => ({ git_user_name: ID.name, git_user_email: ID.email }),
    sleep: async (ms: number) => { sleeps.push(ms); },
    fault: (p: GitFaultPoint) => {
      faults.push(p);
      if (crash === p) { crash = undefined; throw new Error('CRASH:' + p); }
    },
    ...(o.fastTestTimeoutMs !== undefined ? { fastTestTimeoutMs: o.fastTestTimeoutMs } : {}),
  };
  const ctx = createGitContext(deps);
  const argvs = (): string[][] => rx.calls.map((c) => c.argv);
  return { ctx, deps, rx, fs, sleeps, faults, cmds: rx.cmds, argvs };
}
