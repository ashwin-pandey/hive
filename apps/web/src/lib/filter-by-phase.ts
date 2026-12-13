import type { Task } from '../api/types';
import { phaseSlug } from './format';

/** Returns the tasks in `slug`'s phase tab, or every task for `all`. Order is preserved. */
export function filterByPhase(tasks: Task[], slug: string): Task[] {
  if (slug === 'all') {
    return [...tasks];
  }
  return tasks.filter((task) => phaseSlug(task.phase) === slug);
}
