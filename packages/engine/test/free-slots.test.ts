import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../src/testing/seed';
import { freeSlots } from '../src/free-slots';

describe('freeSlots', () => {
  it('is global_max_parallel minus the sessions in starting or running', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    expect(freeSlots(env.ctx)).toBe(4);
    seedSession(env.db, { state: 'running' });
    seedSession(env.db, { state: 'starting' });
    seedSession(env.db, { state: 'ended' });
    seedSession(env.db, { state: 'closed' });
    expect(freeSlots(env.ctx)).toBe(2);
  });
  it('reads the setting from the database, and can go negative', () => {
    const env = createTestEnv();
    seedRun(env.db);
    env.db.tables.settings.global_max_parallel = 1;
    seedSession(env.db, { state: 'running' });
    seedSession(env.db, { state: 'running' });
    expect(freeSlots(env.ctx)).toBe(-1);
  });
});
