import type { TaskWaitReason } from '../api/types';

const WAIT_CHIP_TEXT: Record<TaskWaitReason, string> = {
  limit: 'Waiting for usage limit reset',
  waiting_slot: 'Waiting for a free slot',
  waiting_quota: 'Waiting for quota',
  waiting_qa: 'Waiting for QA',
  waiting_profile: 'Waiting for a profile',
  merge_conflict: 'Merge conflict, rebuilding',
};

export function waitChipText(reason: TaskWaitReason): string {
  return WAIT_CHIP_TEXT[reason];
}
