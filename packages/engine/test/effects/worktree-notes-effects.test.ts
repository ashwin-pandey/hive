import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { ensureTaskWorktree, createWorktreeEffect } from '../../src/effects/ensure-task-worktree';
import { appendSessionNotes } from '../../src/effects/append-session-notes';

describe('ensureTaskWorktree', () => {
  it('adds the worktree from the run branch and records branch and base_sha', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building', branch: null, base_sha: null });
    const r = await ensureTaskWorktree(env.ctx, 'r-000001.t1');
    expect(r).toEqual({ path: '/work/wt' });
    expect(env.git.callsOf('resolveRef')[0]!.args).toEqual(['r-000001', 'orch/r-000001/run']);
    expect(env.git.callsOf('addWorktree')[0]!.args).toEqual(['r-000001.t1', 'orch/r-000001/t1', 'orch/r-000001/run']);
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ branch: 'orch/r-000001/t1', base_sha: 'b'.repeat(40), state: 'building' });
  });
  it('keeps an existing base_sha', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building', base_sha: 'e'.repeat(40) });
    await ensureTaskWorktree(env.ctx, 'r-000001.t1');
    expect(env.db.tables.tasks.get('r-000001.t1')!.base_sha).toBe('e'.repeat(40));
  });
  it('a git failure rejects and changes nothing', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building', branch: null });
    env.git.failures.addWorktree = new Error('disk full');
    await expect(ensureTaskWorktree(env.ctx, 'r-000001.t1')).rejects.toThrow('disk full');
    expect(env.db.tables.tasks.get('r-000001.t1')!.branch).toBeNull();
  });
  it('createWorktreeEffect only queues a POST closure that calls it', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t); createWorktreeEffect(e); return e; });
    expect(ec.post.length).toBe(1);
    expect(env.git.calls.length).toBe(0);
    await ec.post[0]!();
    expect(env.git.callsOf('addWorktree').length).toBe(1);
  });
});
describe('appendSessionNotes', () => {
  it('appends the notes after commit and writes one memory.note_added event per appended note', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    await env.memory.appendNotes('r-000001', 's_00000000', ['old note']);
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t, { params: { session_id: 's_00000001', notes: ['use pnpm', 'run lint'] } }); appendSessionNotes(e); return e; });
    expect(ec.post.length).toBe(1);
    await ec.post[0]!();
    expect(env.memory.notes.map((n) => n.text)).toEqual(['old note', 'use pnpm', 'run lint']);
    expect(env.db.tables.events.map((e) => [e.kind, e.payload])).toEqual([['memory.note_added', { seq: 2, text: 'use pnpm' }], ['memory.note_added', { seq: 3, text: 'run lint' }]]);
    expect(env.db.tables.events[0]).toMatchObject({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000001' });
  });
  it('queues nothing when there are no notes or no session id', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa' });
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t, { params: { session_id: 's_00000001' } }); appendSessionNotes(a); expect(a.post.length).toBe(0);
      const b = makeEffectCtx(env, t, { params: { notes: ['x'] } }); appendSessionNotes(b); expect(b.post.length).toBe(0);
    });
  });
  it('writes no event when every note was already stored', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    await env.memory.appendNotes('r-000001', 's_00000001', ['same']);
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t, { params: { session_id: 's_00000001', notes: ['same'] } }); appendSessionNotes(e); return e; });
    await ec.post[0]!();
    expect(env.db.tables.events.length).toBe(0);
  });
});
