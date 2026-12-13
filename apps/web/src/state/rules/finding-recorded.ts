import type { EventRow, Finding, FindingSeverity } from '../../api/types';
import type { AppState } from '../types';

export function findingRecorded(state: AppState, event: EventRow): AppState {
  const taskId = event.task_id;
  if (taskId === null || !Object.prototype.hasOwnProperty.call(state.findings, taskId)) return state;
  const runId = event.run_id;
  const sessionId = event.session_id;
  // A finding row needs run and session ids; without them the event cannot be stored.
  if (runId === null || sessionId === null) return state;
  const stored = state.findings[taskId] ?? [];
  const findingId = event.payload.finding_id as number;
  if (stored.some((f) => f.id === findingId)) return state;
  const row: Finding = {
    id: findingId,
    run_id: runId,
    task_id: taskId,
    session_id: sessionId,
    severity: event.payload.severity as FindingSeverity,
    file: event.payload.file as string | null,
    line: event.payload.line as number | null,
    reason: event.payload.reason as string,
    created_at: event.ts,
  };
  const list = [...stored, row].sort((a, b) => a.id - b.id);
  return { ...state, findings: { ...state.findings, [taskId]: list } };
}
