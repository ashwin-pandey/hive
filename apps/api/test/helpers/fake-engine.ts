// Records every EngineApi call. Set `results[method]` to change what a method returns (default { ok: true }).
export interface FakeEngine {
  calls: Array<{ method: string; args: unknown[] }>;
  results: Record<string, unknown>;
  [method: string]: any;
}

export function createFakeEngine(): any {
  const e: any = { calls: [], results: {} };
  const defaults: Record<string, unknown> = {
    githubStatus: { ok: true, message: 'github.com: Logged in' },
    listMemoryNotes: [],
    readSessionLogTail: '',
    openPullRequest: { ok: true },
  };
  for (const m of ['start', 'stop', 'kick', 'approvePlan', 'rejectPlan', 'pauseRun', 'resumeRun', 'cancelRun', 'cancelTask', 'skipTask',
    'retryTask', 'openPullRequest', 'githubStatus', 'checkRepoAccess', 'listMemoryNotes', 'readSessionLogTail', 'listAccountModels']) {
    e[m] = async (...args: unknown[]) => {
      e.calls.push({ method: m, args });
      const r = e.results[m];
      if (typeof r === 'function') return (r as (...a: unknown[]) => unknown)(...args);
      return r !== undefined ? r : m in defaults ? defaults[m] : { ok: true };
    };
  }
  e.kick = () => { e.calls.push({ method: 'kick', args: [] }); };
  return e;
}
