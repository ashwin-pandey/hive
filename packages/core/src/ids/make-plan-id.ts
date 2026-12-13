import type { PlanId, RunId } from '../types';

export function makePlanId(runId: RunId, version: number): PlanId {
  if (!Number.isInteger(version) || version < 1) {
    throw new Error(`invalid plan version: ${version}`);
  }
  return `${runId}.v${version}`;
}
