import type { Task, TaskId } from '@orch/core/types';

// Same conversion as util/iso-fields toIso, inlined: the lint rule for `util/*` imports blocks that path.
function toIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function taskView(task: Task, depIds: TaskId[]): Record<string, unknown> {
  const { contract_json, guidance: _guidance, ...rest } = task;
  return {
    ...rest,
    contract: JSON.parse(contract_json),
    deps: depIds,
    wait_until: task.wait_until === null ? null : toIso(task.wait_until),
    created_at: toIso(task.created_at),
    updated_at: toIso(task.updated_at),
  };
}
