import { describe, expect, it } from 'vitest';
import { createEventRepo } from '../../src/repos/create-event-repo';
import { makeRun, makeTask, openRaw, seed } from '../helpers/fixtures';

function ev(over: Record<string, unknown> = {}) {
  return { run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: 1000, kind: 'run.created', payload: {}, ...over } as never;
}

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'run', makeRun({ id: 'r-4kx9m3' as never }));
  seed(raw, 'task', makeTask(1));
  return { raw, repo: createEventRepo(raw) };
}

describe('createEventRepo', () => {
  it('newestEventId is 0 without events and the highest id afterwards', () => {
    const { repo } = setup();
    expect(repo.newestEventId()).toBe(0);
    repo.insertEvent(ev());
    repo.insertEvent(ev());
    expect(repo.newestEventId()).toBe(2);
  });

  it('insertEvent returns ids 1, 2, ... and listEventsAfter returns the payload as an object', () => {
    const { repo } = setup();
    expect(repo.insertEvent(ev({ kind: 'task.state_changed', task_id: 'r-4kx9m2.t1', ts: 2000, payload: { from: 'ready', to: 'building', attempt: 1 } }))).toBe(1);
    expect(repo.insertEvent(ev())).toBe(2);
    expect(repo.listEventsAfter({ after: 0, limit: 10 })[0]).toEqual({
      id: 1, run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', session_id: null, ts: 2000, kind: 'task.state_changed',
      payload: { from: 'ready', to: 'building', attempt: 1 },
    });
  });

  it('listEventsAfter returns ids strictly greater than after, ascending, at most limit', () => {
    const { repo } = setup();
    for (let i = 0; i < 5; i++) repo.insertEvent(ev({ ts: 1000 + i }));
    expect(repo.listEventsAfter({ after: 0, limit: 10 }).map((e) => e.id)).toEqual([1, 2, 3, 4, 5]);
    expect(repo.listEventsAfter({ after: 2, limit: 2 }).map((e) => e.id)).toEqual([3, 4]);
    expect(repo.listEventsAfter({ after: 5, limit: 10 })).toEqual([]);
  });

  it('listEventsAfter with run_id returns only that run; without it returns every event including run-less ones', () => {
    const { repo } = setup();
    repo.insertEvent(ev());
    repo.insertEvent(ev({ run_id: 'r-4kx9m3' }));
    repo.insertEvent(ev({ run_id: null, kind: 'setting.changed', payload: { key: 'park_threshold' } }));
    expect(repo.listEventsAfter({ after: 0, run_id: 'r-4kx9m2' as never, limit: 10 }).map((e) => e.id)).toEqual([1]);
    expect(repo.listEventsAfter({ after: 0, limit: 10 }).map((e) => e.id)).toEqual([1, 2, 3]);
    expect(repo.listEventsAfter({ after: 0, limit: 10 })[2]?.run_id).toBeNull();
  });

  it('throws for an unknown event kind and an unknown run', () => {
    const { repo } = setup();
    expect(() => repo.insertEvent(ev({ kind: 'limit_hit' }))).toThrow();
    expect(() => repo.insertEvent(ev({ run_id: 'r-zzzzzz' }))).toThrow();
  });

  it('rows can never be deleted or updated (database triggers)', () => {
    const { raw, repo } = setup();
    repo.insertEvent(ev());
    expect(() => raw.exec('DELETE FROM event')).toThrow();
    expect(() => raw.exec('UPDATE event SET ts = 5')).toThrow();
  });
});
