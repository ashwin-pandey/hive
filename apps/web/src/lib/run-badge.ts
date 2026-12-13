import type { RunState } from '../api/types';
import type { Tone } from './tone';

interface Badge {
  tone: Tone;
  label: string;
}

const RUN_BADGES: Record<RunState, Badge> = {
  planning: { tone: 'blue', label: 'Planning' },
  awaiting_approval: { tone: 'sun', label: 'Awaiting approval' },
  running: { tone: 'blue', label: 'Running' },
  paused: { tone: 'sun', label: 'Paused' },
  finishing: { tone: 'blue', label: 'Finishing' },
  done: { tone: 'leaf', label: 'Done' },
  failed: { tone: 'rust', label: 'Failed' },
  cancelled: { tone: 'muted', label: 'Cancelled' },
};

export function runBadge(state: RunState): { tone: Tone; label: string } {
  return RUN_BADGES[state];
}
