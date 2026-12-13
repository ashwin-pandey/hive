import type { RunId, TaskId } from '../types';

export function makeTaskId(runId: RunId, n: number): TaskId {
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`invalid task number: ${n}`);
  }
  return `${runId}.t${n}`;
}
