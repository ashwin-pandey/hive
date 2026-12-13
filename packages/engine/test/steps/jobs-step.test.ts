import { describe, it, expect, vi } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { startJob } from '../../src/start-job';
import { jobsStep } from '../../src/jobs-step';

const calls = vi.hoisted(() => ({ list: [] as string[] }));
vi.mock('../../src/run-checks-job', () => ({ runChecksJob: async (_c: unknown, id: string) => { calls.list.push('checks:' + id); } }));
vi.mock('../../src/run-merge-job', () => ({ runMergeJob: async (_c: unknown, id: string) => { calls.list.push('merge:' + id); } }));
vi.mock('../../src/run-final-check-job', () => ({ runFinalCheckJob: async (_c: unknown, id: string) => { calls.list.push('final:' + id); } }));
const flush = () => new Promise((r) => setImmediate(r));

describe('startJob', () => {
  it('registers the key while the job runs, removes it afterwards and kicks', async () => {
    const env = createTestEnv();
    let release!: () => void;
    startJob(env.ctx, 'merge:r-000001', () => new Promise<void>((r) => { release = r; }));
    expect(env.state.jobs.has('merge:r-000001')).toBe(true);
    release();
    await flush();
    expect(env.state.jobs.size).toBe(0);
    expect(env.kicks.count).toBe(1);
  });
  it('does nothing when a job with the same key is already running', async () => {
    const env = createTestEnv();
    let n = 0;
    startJob(env.ctx, 'k', () => new Promise<void>(() => { n++; }));
    startJob(env.ctx, 'k', async () => { n += 10; });
    await flush();
    expect(n).toBe(1);
    expect(env.state.jobs.size).toBe(1);
  });
  it('a throwing job is logged, written as an error event with scope = key, and never rejects', async () => {
    const env = createTestEnv();
    startJob(env.ctx, 'checks:r-000001.t1', async () => { throw new Error('boom'); });
    await flush();
    expect(env.log.find('job.error')[0]!.fields).toEqual({ job: 'checks:r-000001.t1', error: 'boom' });
    expect(env.db.tables.events[0]).toMatchObject({ kind: 'error', run_id: null, payload: { code: 'job_error', message: 'boom', scope: 'checks:r-000001.t1' } });
    expect(env.state.jobs.size).toBe(0);
  });
});
describe('jobsStep', () => {
  it('starts a checks job per checking task of running, paused and finishing runs', async () => {
    const env = createTestEnv(); calls.list.length = 0;
    seedRun(env.db, { state: 'paused' }); seedRun(env.db, { id: 'r-000002', state: 'done' });
    seedTask(env.db, { n: 1, state: 'checking' }); seedTask(env.db, { n: 2, state: 'ready' }); seedTask(env.db, { n: 1, run_id: 'r-000002', state: 'checking' });
    jobsStep(env.ctx);
    await flush();
    expect(calls.list).toEqual(['checks:r-000001.t1']);
  });
  it('does not start a second checks job for a task whose job is running, nor for a cancelling run', async () => {
    const env = createTestEnv(); calls.list.length = 0;
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'checking' });
    env.state.jobs.set('checks:r-000001.t1', new Promise(() => undefined));
    jobsStep(env.ctx);
    env.state.jobs.clear();
    env.state.cancelling.add('r-000001');
    jobsStep(env.ctx);
    await flush();
    expect(calls.list).toEqual([]);
  });
  it('starts a merge job for a running run with a merging task; not for a paused run; not while the key is on hold', async () => {
    const env = createTestEnv(); calls.list.length = 0;
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'merging' });
    env.state.mergeHold.set('r-000001', 10000);
    jobsStep(env.ctx);
    await flush();
    expect(calls.list).toEqual([]);
    env.clock.advance(10000);
    jobsStep(env.ctx);
    await flush();
    expect(calls.list).toEqual(['merge:r-000001']);
    const e2 = createTestEnv(); calls.list.length = 0;
    seedRun(e2.db, { state: 'paused' }); seedTask(e2.db, { n: 1, state: 'merging' });
    jobsStep(e2.ctx);
    await flush();
    expect(calls.list).toEqual([]);
  });
  it('starts the final-check job for a finishing run', async () => {
    const env = createTestEnv(); calls.list.length = 0;
    seedRun(env.db, { state: 'finishing' });
    jobsStep(env.ctx);
    await flush();
    expect(calls.list).toEqual(['final:r-000001']);
  });
});
