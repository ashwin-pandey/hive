import type {
  AdapterDeps,
  AgentAdapter,
  AgentRun,
  CancelReason,
  ClaudeAdapterConfig,
  ListModelsResult,
  ProbeRequest,
  ProbeResult,
  RunFinish,
  RunRequest,
  SessionEvent,
} from '@orch/core/ports';
import type { Provider } from '@orch/core/enums';
import { ClaudeRun } from './claude/claude-run';
import { validateRunRequest } from './claude/validate-run-request';
import type { RunDialect } from './run-dialect';
import { spawnFailedFinish } from './spawn-failed-finish';

/** An AgentAdapter for any CLI described by a RunDialect. The Claude adapter keeps its own factory (same machinery, default dialect). */
export function createCliAdapter(
  provider: Provider,
  dialect: RunDialect,
  cfg: ClaudeAdapterConfig,
  deps: AdapterDeps,
  probe: (req: ProbeRequest) => Promise<ProbeResult>,
  listModels?: (req: ProbeRequest) => Promise<ListModelsResult>,
): AgentAdapter {
  const run = (req: RunRequest, onEvent: (e: SessionEvent) => void): AgentRun => {
    const bad = validateRunRequest(req);
    if (bad === null) return new ClaudeRun(cfg, deps, req, onEvent, dialect);

    const finished = new Promise<RunFinish>((resolve) => {
      queueMicrotask(() => {
        try {
          onEvent({ type: 'spawn_error', code: bad.code, message: bad.message });
        } catch (error) {
          try {
            deps.log.error('onEvent threw', { error: error instanceof Error ? error.message : String(error) });
          } catch {
            // ignore
          }
        }
        resolve(spawnFailedFinish(0, bad.message));
      });
    });
    return { pid: null, finished, getDeadlineMono: () => 0, setDeadlineMono: () => undefined } as AgentRun;
  };

  return {
    provider,
    run,
    async cancel(r: AgentRun, reason: CancelReason): Promise<void> {
      if (r instanceof ClaudeRun) return r.cancel(reason);
      await r.finished;
    },
    probe,
    ...(listModels !== undefined ? { listModels } : {}),
  } as AgentAdapter;
}
