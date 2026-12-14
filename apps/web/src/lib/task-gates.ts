import type { Session, Task } from '../api/types';

export type Gate = 'pass' | 'fail' | 'run' | 'wait';
export type Gates = [Gate, Gate, Gate, Gate];

export const GATE_NAMES = ['Build', 'Exit', 'QA', 'Merge'] as const;
export const GATE_WORD: Record<Gate, string> = { pass: 'Passed', fail: 'Failed', run: 'Running', wait: 'Waiting' };
export const GATE_COLOR: Record<Gate, string> = { pass: '#2BA84A', fail: '#D9522B', run: '#2A66F2', wait: '#DCD9CE' };

function lastSession(sessions: Session[]): Session | undefined {
  let last: Session | undefined;
  for (const s of sessions) {
    if (last === undefined || s.started_at > last.started_at) last = s;
  }
  return last;
}

/** Build, exit-check, QA and merge gate status, derived from the task state and its latest session. */
export function taskGates(task: Task, sessions: Session[]): Gates {
  switch (task.state) {
    case 'building':
      return ['run', 'wait', 'wait', 'wait'];
    case 'checking':
      return ['pass', 'run', 'wait', 'wait'];
    case 'qa':
      return ['pass', 'pass', 'run', 'wait'];
    case 'merging':
      return ['pass', 'pass', 'pass', 'run'];
    case 'merged':
      return ['pass', 'pass', 'pass', 'pass'];
    case 'needs_you': {
      const last = lastSession(sessions.filter((s) => s.task_id === task.id));
      if (last?.role === 'qa') return ['pass', 'pass', 'fail', 'wait'];
      if (task.needs_reason === 'conflicts_exhausted') return ['pass', 'pass', 'pass', 'fail'];
      return ['fail', 'wait', 'wait', 'wait'];
    }
    default:
      return ['wait', 'wait', 'wait', 'wait'];
  }
}

export type BoardColumn = 'Blocked' | 'Building' | 'Rework' | 'In QA' | 'Merged';
export const BOARD_COLUMNS: Array<{ name: BoardColumn; tone: 'muted' | 'blue' | 'rust' | 'sun' | 'leaf'; color: string }> = [
  { name: 'Blocked', tone: 'muted', color: '#6B6A64' },
  { name: 'Building', tone: 'blue', color: '#2A66F2' },
  { name: 'Rework', tone: 'rust', color: '#D9522B' },
  { name: 'In QA', tone: 'sun', color: '#F2A500' },
  { name: 'Merged', tone: 'leaf', color: '#2BA84A' },
];

/** The pipeline board column a task sits in, or null for skipped and cancelled tasks. */
export function boardColumn(task: Task): BoardColumn | null {
  switch (task.state) {
    case 'blocked':
      return 'Blocked';
    case 'ready':
      return task.attempt > 0 ? 'Rework' : 'Blocked';
    case 'building':
    case 'checking':
    case 'merging':
      return task.attempt > 0 ? 'Rework' : 'Building';
    case 'needs_you':
      return 'Rework';
    case 'qa':
      return 'In QA';
    case 'merged':
      return 'Merged';
    default:
      return null;
  }
}
