import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { taskWaitChanged } from '../../../src/state/rules/task-wait-changed';
import { mergeResult } from '../../../src/state/rules/merge-result';

const T2 = 'r-4kx9m2.t2';

describe('taskWaitChanged', () => {
  const ev = (payload: Record<string, unknown>) => makeEvent({ task_id: T2, kind: 'task.wait_changed', payload });
  it('sets wait_reason and converts wait_until milliseconds to ISO', () => {
    const s = taskWaitChanged(stateFromFixture('running'), ev({ wait_reason: 'limit', wait_until: 1797120000000 }));
    expect(s.tasks[T2]?.wait_reason).toBe('limit');
    expect(s.tasks[T2]?.wait_until).toBe('2026-12-13T00:00:00.000Z');
  });
  it('clears both fields with nulls', () => {
    const s = taskWaitChanged(stateFromFixture('limit-banner'), ev({ wait_reason: null, wait_until: null }));
    expect(s.tasks[T2]?.wait_reason).toBeNull();
    expect(s.tasks[T2]?.wait_until).toBeNull();
  });
  it('keeps a null wait_until when only the reason is given', () => {
    const s = taskWaitChanged(stateFromFixture('running'), ev({ wait_reason: 'waiting_slot', wait_until: null }));
    expect(s.tasks[T2]?.wait_until).toBeNull();
  });
  it('queues a task refetch for an unknown task', () => {
    const s = taskWaitChanged(initialState(), ev({ wait_reason: 'limit', wait_until: null }));
    expect(s.pending).toEqual([{ kind: 'task', id: T2 }]);
    expect(s.tasks).toEqual({});
  });
});

describe('mergeResult', () => {
  const ev = (payload: Record<string, unknown>, task: string = T2) => makeEvent({ task_id: task, kind: 'merge.result', payload });
  it('stores the message as last_failure when the merge was not ok', () => {
    const s = mergeResult(stateFromFixture('running'), ev({ result: 'red', merged_sha: null, message: 'fast test failed' }));
    expect(s.tasks[T2]?.last_failure).toBe('fast test failed');
    expect(s.tasks[T2]?.merged_sha).toBeNull();
  });
  it('stores merged_sha when the merge was ok', () => {
    const sha = 'a'.repeat(40);
    const s = mergeResult(stateFromFixture('running'), ev({ result: 'ok', merged_sha: sha, message: '' }));
    expect(s.tasks[T2]?.merged_sha).toBe(sha);
    expect(s.tasks[T2]?.last_failure).toBeNull();
  });
  it('handles conflict and error as failures', () => {
    for (const result of ['conflict', 'error']) {
      const s = mergeResult(stateFromFixture('running'), ev({ result, merged_sha: null, message: 'm-' + result }));
      expect(s.tasks[T2]?.last_failure).toBe('m-' + result);
    }
  });
  it('ignores an unknown task', () => {
    const base = initialState();
    expect(mergeResult(base, ev({ result: 'ok', merged_sha: 'x', message: '' }))).toBe(base);
  });
});
