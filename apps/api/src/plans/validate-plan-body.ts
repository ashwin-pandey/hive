import type { OverlapConflict, OverlapTask } from '@orch/core/types';
import type { PlanGraphOps } from '../api-deps';
import { planBodySchema } from './plan-body-schema';

export interface PlanProblemField { field: string; message: string }

function describeOverlap(c: OverlapConflict): string {
  const globs = c.globs.map((g) => `"${g}"`).join(', ');
  if (c.kind === 'overlap') return `scope_overlap: tasks ${c.tasks.join(' and ')} have no dependency path but their allow globs overlap (${globs})`;
  if (c.kind === 'shared_unowned') return `shared_unowned: task ${c.tasks[0]} allows shared file ${globs} but does not list it in owns_shared`;
  return `shared_multi_owner: shared file ${globs} is owned by tasks ${c.tasks.join(',')}; at most one task may own it`;
}

export function validatePlanBody(body: unknown, graph: PlanGraphOps): PlanProblemField[] {
  const parsed = planBodySchema.safeParse(body);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => ({ field: i.path.length > 0 ? i.path.map(String).join('.') : 'body', message: i.message }));
  }
  const tasks = parsed.data.tasks;
  const err = (message: string): PlanProblemField => ({ field: 'tasks', message });
  const seen = new Set<number>();
  const errors: PlanProblemField[] = [];
  for (const t of tasks) {
    if (seen.has(t.n)) errors.push(err(`n_duplicate: task number ${t.n} is used more than once`));
    seen.add(t.n);
  }
  const sorted = tasks.map((t) => t.n).sort((a, b) => a - b);
  if (errors.length === 0 && sorted.some((n, i) => n !== i + 1)) {
    errors.push(err(`n_not_contiguous: task numbers must be 1..${tasks.length}, got ${sorted.join(',')}`));
  }
  if (errors.length > 0) return errors;
  const nodes = tasks.map((t) => ({ n: t.n, deps: t.deps }));
  for (const u of graph.unknownDeps(nodes)) errors.push(err(`dep_unknown: task ${u.n} depends on missing task ${u.dep}`));
  for (const c of graph.detectCycles(nodes)) errors.push(err(`dep_cycle: tasks ${c.join(',')} depend on each other`));
  if (errors.length > 0) return errors;
  const overlapTasks: OverlapTask[] = tasks.map((t) => ({ n: t.n, deps: t.deps, allow: t.contract.scope.allow, owns_shared: t.owns_shared }));
  for (const c of graph.overlapCheck({ tasks: overlapTasks })) errors.push(err(describeOverlap(c)));
  return errors;
}
