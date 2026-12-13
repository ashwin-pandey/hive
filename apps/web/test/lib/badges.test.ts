import { describe, expect, it } from 'vitest';
import { runBadge } from '../../src/lib/run-badge';
import { taskBadge } from '../../src/lib/task-badge';
import type { RunState, TaskState } from '../../src/api/types';

describe('runBadge', () => {
  const table: Array<[RunState, string, string]> = [
    ['planning', 'blue', 'Planning'], ['awaiting_approval', 'sun', 'Awaiting approval'], ['running', 'blue', 'Running'],
    ['paused', 'sun', 'Paused'], ['finishing', 'blue', 'Finishing'], ['done', 'leaf', 'Done'], ['failed', 'rust', 'Failed'], ['cancelled', 'muted', 'Cancelled'],
  ];
  for (const [state, tone, label] of table) {
    it(`${state} -> ${tone} ${label}`, () => expect(runBadge(state)).toEqual({ tone, label }));
  }
});

describe('taskBadge', () => {
  const table: Array<[TaskState, string, string]> = [
    ['blocked', 'muted', 'Blocked'], ['ready', 'muted', 'Ready'], ['building', 'blue', 'Building'], ['checking', 'blue', 'Checking'],
    ['qa', 'blue', 'In QA'], ['merging', 'blue', 'Merging'], ['merged', 'leaf', 'Merged'], ['needs_you', 'rust', 'Needs you'],
    ['skipped', 'muted', 'Skipped'], ['cancelled', 'muted', 'Cancelled'],
  ];
  for (const [state, tone, label] of table) {
    it(`${state} -> ${tone} ${label}`, () => expect(taskBadge(state)).toEqual({ tone, label }));
  }
});
