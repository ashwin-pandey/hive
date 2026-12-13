import type { OverlapConflict, OverlapTask } from '../types';
import { globsOverlap } from './globs-overlap';

export const SHARED_FILES: readonly string[] = ['package.json', 'pnpm-lock.yaml', 'package-lock.json', 'yarn.lock'];

/** True when `from` reaches `to` by following `deps` transitively. */
function reaches(from: number, to: number, byN: Map<number, OverlapTask>): boolean {
  const seen = new Set<number>();
  const stack = [from];
  while (stack.length > 0) {
    const cur = stack.pop() as number;
    const task = byN.get(cur);
    if (!task) continue;
    for (const d of task.deps) {
      if (d === to) return true;
      if (!seen.has(d)) {
        seen.add(d);
        stack.push(d);
      }
    }
  }
  return false;
}

/** Finds conflicts between plan tasks: overlapping allow-globs in unrelated tasks, and shared-file ownership problems. */
export function overlapCheck(input: { tasks: OverlapTask[] }): OverlapConflict[] {
  const tasks = [...input.tasks].sort((x, y) => x.n - y.n);
  const byN = new Map<number, OverlapTask>(tasks.map((t) => [t.n, t]));
  const conflicts: OverlapConflict[] = [];

  // 1. Overlapping allow-globs between unrelated pairs.
  for (let i = 0; i < tasks.length; i++) {
    for (let j = i + 1; j < tasks.length; j++) {
      const a = tasks[i]!;
      const b = tasks[j]!;
      if (reaches(a.n, b.n, byN) || reaches(b.n, a.n, byN)) continue;
      let found = false;
      for (const ga of a.allow) {
        for (const gb of b.allow) {
          if (globsOverlap(ga, gb)) {
            conflicts.push({ kind: 'overlap', tasks: [a.n, b.n], globs: [ga, gb] });
            found = true;
            break;
          }
        }
        if (found) break;
      }
    }
  }

  // 2. Shared files matched by an allow-glob without being owned.
  for (const t of tasks) {
    for (const file of SHARED_FILES) {
      if (t.owns_shared.includes(file)) continue;
      const glob = t.allow.find((g) => globsOverlap(g, file));
      if (glob !== undefined) {
        conflicts.push({ kind: 'shared_unowned', tasks: [t.n], globs: [glob, file] });
      }
    }
  }

  // 3. Shared files owned by two or more tasks.
  for (const file of SHARED_FILES) {
    const owners = tasks.filter((t) => t.owns_shared.includes(file)).map((t) => t.n);
    if (owners.length >= 2) {
      conflicts.push({ kind: 'shared_multi_owner', tasks: owners, globs: [file] });
    }
  }

  return conflicts;
}
