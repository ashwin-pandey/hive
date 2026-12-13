import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EVENT_KINDS } from '../../src/api/event-kinds';

const typesText = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../src/api/types.ts'), 'utf8');

describe('EVENT_KINDS', () => {
  it('lists the 20 event kinds in contract order', () => {
    expect([...EVENT_KINDS]).toEqual([
      'run.created', 'run.state_changed', 'plan.saved', 'plan.approved', 'task.state_changed', 'task.wait_changed',
      'session.state_changed', 'check.recorded', 'qa.verdict', 'finding.recorded', 'merge.result', 'memory.note_added',
      'limit.hit', 'usage.updated', 'budget.exhausted', 'tick.gap', 'setting.changed', 'account.changed', 'profile.changed', 'error',
    ]);
  });
});

describe('types.ts', () => {
  it('exports every API view type', () => {
    const names = [
      'RunState', 'RunPauseReason', 'TaskState', 'TaskWaitReason', 'NeedsYouReason', 'SessionState', 'Role', 'ModelAlias', 'EventKind',
      'Problem', 'ProblemField', 'Page', 'TaskCounts', 'ExitContract', 'Run', 'Task', 'Session', 'SessionDetail', 'CheckResult', 'Finding',
      'MemoryNote', 'Account', 'Profile', 'Settings', 'PlanTask', 'PlanBody', 'Plan', 'PlanVersion', 'PlanDetail', 'RepoPolicy',
      'GithubStatus', 'EventRow', 'EventHistory', 'CreateRunRequest', 'CreateAccountRequest', 'PatchAccountRequest',
      'CreateProfileRequest', 'PatchProfileRequest', 'PatchSettingsRequest', 'RetryTaskRequest',
    ];
    for (const n of names) expect(typesText).toMatch(new RegExp(`export (type|interface) ${n}\\b`));
  });
  it('keeps task deps as ids and plan deps as numbers', () => {
    expect(typesText).toMatch(/deps: string\[\]; state: TaskState/);
    expect(typesText).toMatch(/deps: number\[\]; owns_shared: string\[\]/);
  });
});
