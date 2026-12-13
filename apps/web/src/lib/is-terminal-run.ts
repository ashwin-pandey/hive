import type { RunState } from '../api/types';

export function isTerminalRun(state: RunState): boolean {
  return state === 'done' || state === 'failed' || state === 'cancelled';
}
