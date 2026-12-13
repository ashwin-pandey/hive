import type { EventRow, Verdict } from '../../api/types';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

export function qaVerdict(state: AppState, event: EventRow): AppState {
  let next = state;
  const sessionId = event.session_id;
  if (sessionId !== null && Object.prototype.hasOwnProperty.call(state.sessions, sessionId)) {
    const session = state.sessions[sessionId];
    if (session) {
      const verdict = event.payload.verdict as Verdict;
      next = { ...next, sessions: { ...next.sessions, [sessionId]: { ...session, verdict } } };
    }
  }
  const taskId = event.task_id;
  const findingCount = event.payload.finding_count;
  if (
    taskId !== null &&
    Object.prototype.hasOwnProperty.call(state.findings, taskId) &&
    typeof findingCount === 'number' &&
    findingCount > 0
  ) {
    next = enqueue(next, { kind: 'findings', id: taskId });
  }
  return next;
}
