import type { EventKind } from './types';

export const EVENT_KINDS: readonly EventKind[] = [
  'run.created',
  'run.state_changed',
  'plan.saved',
  'plan.approved',
  'task.state_changed',
  'task.wait_changed',
  'session.state_changed',
  'check.recorded',
  'qa.verdict',
  'finding.recorded',
  'merge.result',
  'memory.note_added',
  'limit.hit',
  'usage.updated',
  'budget.exhausted',
  'tick.gap',
  'setting.changed',
  'account.changed',
  'profile.changed',
  'error',
];
