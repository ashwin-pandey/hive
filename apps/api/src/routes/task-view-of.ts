import type { Reads } from '@orch/core/ports';
import type { Task, TaskDep, TaskId } from '@orch/core/types';
import { taskView } from '../views/task-view';

// Task number: the digits after the last `.t` (r-4kx9m2.t10 -> 10).
const suffix = (id: string): number => Number(id.slice(id.lastIndexOf('.t') + 2));

export function taskDepIds(deps: TaskDep[], taskId: TaskId): TaskId[] {
  return deps
    .filter((d) => d.task_id === taskId)
    .map((d) => d.depends_on)
    .sort((a, b) => suffix(a) - suffix(b));
}

export function taskViewOf(db: Reads, task: Task): Record<string, unknown> {
  return taskView(task, taskDepIds(db.listTaskDeps(task.run_id), task.id));
}
