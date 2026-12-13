import type { DispatchItem, ReadyInput, ReadyInputTask, ReadyOutput } from '../types';

/**
 * Decides which blocked tasks become ready (promote) and which ready or QA tasks get a session now (dispatch).
 * Pure: time comes from `input.now`; the input is never modified.
 */
export function readyTasks(input: ReadyInput): ReadyOutput {
  const byId = new Map<string, ReadyInputTask>();
  for (const task of input.tasks) byId.set(task.id, task);

  const isSatisfied = (id: string): boolean => {
    const dep = byId.get(id);
    return dep !== undefined && (dep.state === 'merged' || dep.state === 'skipped');
  };

  const depsOf = new Map<string, string[]>();
  for (const row of input.deps) {
    const list = depsOf.get(row.task_id);
    if (list) list.push(row.depends_on);
    else depsOf.set(row.task_id, [row.depends_on]);
  }

  const liveQaTasks = new Set<string>();
  for (const session of input.sessions) {
    if (session.task_id !== null && (session.state === 'starting' || session.state === 'running')) {
      liveQaTasks.add(session.task_id);
    }
  }

  const promote: ReadyInputTask[] = [];
  const dispatch: Array<{ task: ReadyInputTask; item: DispatchItem }> = [];

  for (const task of input.tasks) {
    if (task.run_state !== 'running') continue;

    if (task.state === 'blocked') {
      const deps = depsOf.get(task.id) ?? [];
      if (deps.every(isSatisfied)) promote.push(task);
      continue;
    }

    const due = task.wait_until === null || task.wait_until <= input.now;
    if (!due) continue;

    if (task.state === 'ready') {
      dispatch.push({ task, item: { task_id: task.id, role: 'builder' } });
    } else if (task.state === 'qa' && !liveQaTasks.has(task.id)) {
      dispatch.push({ task, item: { task_id: task.id, role: 'qa' } });
    }
  }

  const sortTasks = (a: ReadyInputTask, b: ReadyInputTask): number => {
    if (a.run_created_at !== b.run_created_at) return a.run_created_at - b.run_created_at;
    if (a.run_id !== b.run_id) return a.run_id < b.run_id ? -1 : 1;
    return a.n - b.n;
  };

  promote.sort(sortTasks);
  dispatch.sort((a, b) => sortTasks(a.task, b.task));

  return {
    promote: promote.map((task) => task.id),
    dispatch: dispatch.map((entry) => entry.item),
  };
}
