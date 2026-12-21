import type { GitOps } from '@orch/core/ports';

export interface FakeGitCall { method: string; args: unknown[] }

/**
 * Recording `GitOps` fake. Each call is pushed to `calls` first; then it rejects with
 * `failures[method]` when set, else resolves `results[method]` (a function is called with
 * the call arguments and its return value is used), else the default for that method.
 */
export interface FakeGit extends GitOps {
  calls: Array<{ method: string; args: unknown[] }>;
  results: Partial<Record<keyof GitOps, unknown>>;   // a value, or a function of the call arguments
  failures: Partial<Record<keyof GitOps, Error>>;
  callsOf(method: keyof GitOps): Array<{ method: string; args: unknown[] }>;
}

// Factories, so array and object defaults are fresh on every call.
const DEFAULTS: Record<keyof GitOps, () => unknown> = {
  ensureBare: () => ({ mirrorPath: '/mirror.git' }),
  fetchBase: () => ({ sha: 'a'.repeat(40) }),
  createRunBranch: () => undefined,
  prepareMergeWorktree: () => ({ path: '/work/merge' }),
  addPlanWorktree: () => ({ path: '/work/plan' }),
  addWorktree: () => ({ path: '/work/wt' }),
  removeWorktree: () => undefined,
  deleteTaskBranch: () => undefined,
  cleanupRun: () => undefined,
  resolveRef: () => 'b'.repeat(40),
  diffNames: () => [],
  diffStatusSince: () => [],
  discardUntracked: () => [],
  finalCommit: () => ({ sha: 'c'.repeat(40), empty: false }),
  checkpointCommit: () => ({ sha: null }),
  mergeTask: () => ({ kind: 'merged', sha: 'd'.repeat(40) }),
  isAncestor: () => true,
  pushRun: () => undefined,
  deleteRemoteBranch: () => undefined,
  findPr: () => null,
  createPr: () => ({ url: 'https://github.com/acme/app/pull/1' }),
  ghAuthStatus: () => ({ ok: true, message: 'ok' }),
  checkRepoAccess: () => undefined,
};

export function createFakeGit(): FakeGit {
  const fake: FakeGit = {
    calls: [],
    results: {},
    failures: {},
    callsOf(method: keyof GitOps): FakeGitCall[] {
      return fake.calls.filter((c) => c.method === method);
    },
  } as unknown as FakeGit;

  const methods = Object.keys(DEFAULTS) as Array<keyof GitOps>;
  const impl: Record<string, unknown> = {};
  for (const method of methods) {
    impl[method] = async (...args: unknown[]): Promise<unknown> => {
      fake.calls.push({ method, args });
      const failure = fake.failures[method];
      if (failure) throw failure;
      const result = fake.results[method];
      if (typeof result === 'function') {
        return (result as (...a: unknown[]) => unknown)(...args);
      }
      if (result !== undefined) return result;
      return DEFAULTS[method]();
    };
  }
  return Object.assign(fake, impl) as FakeGit;
}
