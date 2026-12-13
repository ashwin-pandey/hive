import type { RunFinish } from '@orch/core/ports';
import { newSummary } from './claude/new-summary';
import { finalizeSummary } from './claude/finalize-summary';

/** RunFinish for a session whose process was rejected or failed to spawn. Never throws; every call returns fresh objects. */
export function spawnFailedFinish(durationMs: number, stderrTail: string): RunFinish {
  return {
    exit_code: null,
    signal: null,
    spawn_failed: true,
    cancel_reason: null,
    duration_ms: durationMs,
    stderr_tail: stderrTail,
    raw_truncated: false,
    oversize_lines: 0,
    parse_errors: 0,
    summary: finalizeSummary(newSummary()),
  };
}
