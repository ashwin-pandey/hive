import type { AgentAdapter, AgentRun, CancelReason, RunFinish, RunRequest, SessionEvent } from '@orch/core/ports';
import type { Provider } from '@orch/core/enums';
import { makeFinish } from './fake-finish';

/** One scripted run: what the next `run` call does. Omitted fields keep their defaults. */
export interface FakeRunScript { pid?: number | null; events?: SessionEvent[]; finish?: Partial<RunFinish> }

/** A run created by the fake adapter; the test decides when it finishes. */
export interface FakeAgentRun extends AgentRun {
  /** Settles `finished` once; later calls do nothing. */
  finish(over?: Partial<RunFinish>): void;
}

export interface FakeAdapter extends AgentAdapter {
  requests: RunRequest[];
  runs: FakeAgentRun[];
  queue: FakeRunScript[];
  /** Called synchronously with each request, before any scripted event is emitted. */
  onRun: ((req: RunRequest) => void) | null;
  cancels: Array<{ reason: CancelReason; pid: number | null }>;
}

/** Scriptable AgentAdapter for tests. Runs stay pending until a script finishes them or a test calls `finish`. */
export function createFakeAdapter(provider: Provider = 'claude_code'): FakeAdapter {
  const requests: RunRequest[] = [];
  const runs: FakeAgentRun[] = [];
  const queue: FakeRunScript[] = [];
  const cancels: Array<{ reason: CancelReason; pid: number | null }> = [];

  const adapter: FakeAdapter = {
    provider,
    requests,
    runs,
    queue,
    onRun: null,
    cancels,
    async probe() {
      return { ok: true, version: '0.0.0', model: 'fake', rate: null };
    },
    run(req, onEvent) {
      requests.push(req);
      if (adapter.onRun) adapter.onRun(req);

      const script: FakeRunScript = queue.shift() ?? {};
      const pid = 'pid' in script ? (script.pid ?? null) : 4000 + runs.length;

      let resolveFinished: (f: RunFinish) => void = () => undefined;
      const finished = new Promise<RunFinish>((resolve) => { resolveFinished = resolve; });
      let settled = false;
      let deadline = 0;

      const run: FakeAgentRun = {
        pid,
        finished,
        finish(over) {
          if (settled) return;
          settled = true;
          resolveFinished(makeFinish(over));
        },
        getDeadlineMono: () => deadline,
        setDeadlineMono: (v) => { deadline = v; },
      };

      runs.push(run);
      for (const event of script.events ?? []) onEvent(event);
      if (script.finish !== undefined) run.finish(script.finish);
      return run;
    },
    async cancel(run, reason) {
      cancels.push({ reason, pid: run.pid });
      // First reason wins: finish() is a no-op once the run has settled.
      (run as FakeAgentRun).finish({ cancel_reason: reason, exit_code: null, signal: 'SIGTERM' });
      await run.finished;
    },
  };
  return adapter;
}
