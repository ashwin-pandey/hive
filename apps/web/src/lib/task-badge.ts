import type { TaskState } from '../api/types';
import type { Tone } from './tone';

interface Badge {
  tone: Tone;
  label: string;
}

const TASK_BADGES: Record<TaskState, Badge> = {
  blocked: { tone: 'muted', label: 'Blocked' },
  ready: { tone: 'muted', label: 'Ready' },
  building: { tone: 'blue', label: 'Building' },
  checking: { tone: 'blue', label: 'Checking' },
  qa: { tone: 'blue', label: 'In QA' },
  merging: { tone: 'blue', label: 'Merging' },
  merged: { tone: 'leaf', label: 'Merged' },
  needs_you: { tone: 'rust', label: 'Needs you' },
  skipped: { tone: 'muted', label: 'Skipped' },
  cancelled: { tone: 'muted', label: 'Cancelled' },
};

export function taskBadge(state: TaskState): { tone: Tone; label: string } {
  return TASK_BADGES[state];
}
