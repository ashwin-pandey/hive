// Next action of a planning run, from the marker file names of its plan directory (engine-spec.md section 7).
// Pure: the caller lists the files and reads review.json; this function does no I/O.

export interface PlanStageInput {
  /** File NAMES in the run plan directory (candidate.json, review.json, revised.flag, kind-<sessionId>, ...). */
  files: string[];
  /** Parsed review.json; null when the file is absent or could not be parsed. */
  review: { gaps: string[]; ok: boolean; skipped?: true } | null;
  /** True when a plan row exists for the run. */
  latest_plan: boolean;
}

export type PlanAction =
  | { action: 'start'; kind: 'planner' | 'plan_review' | 'plan_revise' }
  | { action: 'ready' };

export function planStage(i: PlanStageInput): PlanAction {
  const has = (name: string): boolean => i.files.includes(name);
  if (!has('candidate.json') && i.latest_plan) return { action: 'start', kind: 'plan_revise' };
  if (!has('candidate.json')) return { action: 'start', kind: 'planner' };
  if (!has('review.json') && !has('revised.flag')) return { action: 'start', kind: 'plan_review' };
  if (!has('revised.flag') && i.review !== null && i.review.gaps.length > 0) {
    return { action: 'start', kind: 'plan_revise' };
  }
  return { action: 'ready' };
}
