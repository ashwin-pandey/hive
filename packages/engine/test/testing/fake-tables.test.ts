import { describe, it, expect } from 'vitest';
import { createFakeTables, snapshotTables, restoreTables, DEFAULT_SETTINGS } from '../../src/testing/fake-tables';

describe('fake tables', () => {
  it('starts empty with the default settings', () => {
    const t = createFakeTables();
    expect(t.runs.size).toBe(0);
    expect(t.tasks.size).toBe(0);
    expect(t.sessions.size).toBe(0);
    expect(t.accounts.size).toBe(0);
    expect(t.profiles.size).toBe(0);
    expect(t.plans.size).toBe(0);
    expect(t.repoPolicies.size).toBe(0);
    expect(t.idempotency.size).toBe(0);
    expect(t.taskDeps).toEqual([]);
    expect(t.checks).toEqual([]);
    expect(t.findings).toEqual([]);
    expect(t.events).toEqual([]);
    expect(t.settings).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.global_max_parallel).toBe(4);
    expect(DEFAULT_SETTINGS.park_threshold).toBe(0.9);
    expect(DEFAULT_SETTINGS.run_budget_base).toBe(10);
    expect(DEFAULT_SETTINGS.run_budget_per_task).toBe(3);
    expect(DEFAULT_SETTINGS.memory_last_n).toBe(20);
    expect(DEFAULT_SETTINGS.pause_run_on_limit).toBe(false);
    expect(DEFAULT_SETTINGS.fast_test).toBeNull();
  });
  it('gives every call its own settings object', () => {
    const a = createFakeTables();
    a.settings.global_max_parallel = 9;
    expect(createFakeTables().settings.global_max_parallel).toBe(4);
    expect(DEFAULT_SETTINGS.global_max_parallel).toBe(4);
  });
  it('snapshot is independent and restore refills the same maps in place', () => {
    const t = createFakeTables();
    t.events.push({ id: 1 } as never);
    t.runs.set('r-000001', { id: 'r-000001', state: 'running' } as never);
    const snap = snapshotTables(t);
    const sameMap = t.runs;
    (t.runs.get('r-000001') as { state: string }).state = 'paused';
    t.events.push({ id: 2 } as never);
    t.runs.set('r-000002', { id: 'r-000002' } as never);
    t.settings.global_max_parallel = 9;
    restoreTables(t, snap);
    expect(t.runs).toBe(sameMap);
    expect(t.runs.size).toBe(1);
    expect((t.runs.get('r-000001') as { state: string }).state).toBe('running');
    expect(t.events.length).toBe(1);
    expect(t.settings.global_max_parallel).toBe(4);
  });
});
