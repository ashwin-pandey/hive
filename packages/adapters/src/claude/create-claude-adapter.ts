import type {
  AdapterDeps,
  AgentAdapter,
  AgentRun,
  CancelReason,
  ClaudeAdapterConfig,
  RunFinish,
  RunRequest,
  SessionEvent,
} from '@orch/core/ports';
import { spawnFailedFinish } from '../spawn-failed-finish';
import { ClaudeRun } from './claude-run';
import { probeClaude } from './probe-claude';
import { validateRunRequest } from './validate-run-request';

export function createClaudeAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter {
  const run = (req: RunRequest, onEvent: (e: SessionEvent) => void): AgentRun => {
    const bad = validateRunRequest(req);
    if (bad === null) return new ClaudeRun(cfg, deps, req, onEvent);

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
    return {
      pid: null,
      finished,
      getDeadlineMono: () => 0,
      setDeadlineMono: () => undefined,
    } as AgentRun;
  };

  return {
    provider: 'claude_code',
    run,
    async cancel(r: AgentRun, reason: CancelReason): Promise<void> {
      if (r instanceof ClaudeRun) return r.cancel(reason);
      await r.finished;
    },
    probe: (req) => probeClaude(cfg, run, req),
    // Claude Code has no command that lists models; it accepts these aliases and resolves each to the latest model of that tier.
    listModels: async () => ({ ok: true, source: 'builtin', models: [{ id: 'sonnet', label: 'Sonnet (latest)' }, { id: 'haiku', label: 'Haiku (latest)' }] }),
  } as AgentAdapter;
}
