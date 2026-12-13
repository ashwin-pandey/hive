import type { ControlResult } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { endTaskControl } from './end-task-control';

export function cancelTask(ctx: EngineCtx, taskId: TaskId): Promise<ControlResult> {
  return endTaskControl(ctx, taskId, 'cancel');
}
