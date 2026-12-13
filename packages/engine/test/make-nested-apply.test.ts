import { describe, it, expect } from 'vitest';
import type { EffectFn } from '../src/effect-types';
import type { EffectRegistry } from '../src/run-effects';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../src/testing/seed';
import { makeNestedApply } from '../src/make-nested-apply';
import { makeLaterApply } from '../src/make-later-apply';

const noop: EffectFn = () => undefined;
function makeReg(overrides: Record<string, EffectFn> = {}): EffectRegistry {
  return new Proxy({} as EffectRegistry, { get: (_t, k: string) => overrides[k] ?? noop });
}

describe('makeNestedApply', () => {
  it('applies task, run and session events inside the caller transaction', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'exited' });
    const out = env.db.tx((t) => {
      const n = makeNestedApply(t, env.ctx, makeReg());
      return [n.task('r-000001.t1', 'cancel', { expected_from: 'ready' }), n.session('s_00000001', 'settle', { expected_from: 'ended' }), n.run('r-000001', 'pause', { expected_from: 'running' })];
    });
    expect(out.map((r) => r.applied)).toEqual([true, true, true]);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('paused');
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['task.state_changed', 'session.state_changed', 'run.state_changed']);
  });
  it('effects receive the same nested api, so an effect can fire another event in the same transaction', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'exited' });
    const reg = makeReg({ record_check_results: (ec) => { ec.apply.session('s_00000001', 'settle', { expected_from: 'ended' }); } });
    env.db.tx((t) => { makeNestedApply(t, env.ctx, reg).task('r-000001.t1', 'checks_pass', { expected_from: 'checking' }); });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('qa');
  });
  it('an exception after a nested apply rolls the nested change back too', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    expect(() => env.db.tx((t) => { makeNestedApply(t, env.ctx, makeReg()).task('r-000001.t1', 'cancel', { expected_from: 'ready' }); throw new Error('later'); })).toThrow('later');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
  });
});

describe('makeLaterApply', () => {
  it('runs one transaction per call and awaits the post closures', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    let ran = 0;
    const later = makeLaterApply(env.ctx, makeReg({ orchestrator_commit: (ec) => { ec.post.push(async () => { ran++; }); } }));
    const r = await later.task('r-000001.t1', 'build_done', { expected_from: 'building' });
    expect(r).toMatchObject({ applied: true, to: 'checking' });
    expect(ran).toBe(1);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('checking');
  });
  it('logs the transition after commit like the public wrappers', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    await makeLaterApply(env.ctx, makeReg()).task('r-000001.t1', 'build_done', { expected_from: 'building' });
    expect(env.log.find('task.transition').length).toBe(1);
  });
  it('a compare-and-set failure becomes {applied:false, reason: cas} and runs no post closure', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    let ran = 0;
    const later = makeLaterApply(env.ctx, makeReg({ orchestrator_commit: (ec) => { ec.post.push(async () => { ran++; }); ec.t.updateTask('r-000001.t1', 'building', { state: 'cancelled' }); } }));
    expect(await later.task('r-000001.t1', 'build_done', { expected_from: 'building' })).toEqual({ applied: false, reason: 'cas' });
    expect(ran).toBe(0);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('building');
  });
  it('a failing post closure is recorded as an error event with the run id and the call still returns applied', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    const later = makeLaterApply(env.ctx, makeReg({ orchestrator_commit: (ec) => { ec.post.push(async () => { throw new Error('git down'); }); } }));
    expect((await later.task('r-000001.t1', 'build_done', { expected_from: 'building' })).applied).toBe(true);
    const err = env.db.tables.events.find((e) => e.kind === 'error')!;
    expect(err.run_id).toBe('r-000001');
    expect(err.payload).toMatchObject({ code: 'post_effect', message: 'git down' });
  });
  it('run and session variants work and refuse unknown ids', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'exited' });
    const later = makeLaterApply(env.ctx, makeReg());
    expect((await later.session('s_00000001', 'settle', { expected_from: 'ended' })).applied).toBe(true);
    expect((await later.run('r-000001', 'pause', { expected_from: 'running' })).applied).toBe(true);
    expect(await later.run('r-000009', 'pause', { expected_from: 'running' })).toEqual({ applied: false, reason: 'missing' });
  });
});
