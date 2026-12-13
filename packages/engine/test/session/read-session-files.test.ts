import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { makeFinish, makeSummary } from '../../src/testing/fake-finish';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { readSessionFiles } from '../../src/read-session-files';
import { computeLimitMessage } from '../../src/limit-message';

const W = '/work/wt';
const good = { status: 'done', summary: 'Done it', files_changed: ['a.ts'], notes_for_memory: [], open_questions: [], assumptions: [] };
const verdict = { verdict: 'pass', summary: 'ok', findings: [], tests_added: [] };
function setup(role: 'builder' | 'qa' | 'planner' = 'builder') {
  const env = createTestEnv();
  seedWorld(env.db);
  if (role === 'planner') { seedRun(env.db, { state: 'planning' }); seedSession(env.db, { role, task_id: null, profile_id: 'pf_000003', state: 'running' }); }
  else { seedRun(env.db); seedTask(env.db, { n: 2, state: role === 'qa' ? 'qa' : 'building', attempt: 1 }); seedSession(env.db, { role, task_id: 'r-000001.t2', attempt: 1, state: 'running', profile_id: role === 'qa' ? 'pf_000002' : 'pf_000001' }); }
  return { env, h: makeHandle(env, 's_00000001') };
}
describe('readSessionFiles (builder)', () => {
  it('valid result: state valid, result_status, and a copy under the results directory', async () => {
    const { env, h } = setup();
    env.fs.files.set(`${W}/.orch/out/result.json`, JSON.stringify(good));
    const r = await readSessionFiles(env.ctx, h, W, makeFinish());
    expect(r).toEqual({ file: { state: 'valid', result_status: 'done', verdict: null }, result: good, verdict: null, planner_json: null, errors: [] });
    expect(JSON.parse(env.fs.files.get(env.deps.paths.resultFile('r-000001', 2, 1))!)).toEqual(good);
  });
  it('missing file and invalid file; no copy for either', async () => {
    const { env, h } = setup();
    expect(await readSessionFiles(env.ctx, h, W, makeFinish())).toEqual({ file: { state: 'missing', result_status: null, verdict: null }, result: null, verdict: null, planner_json: null, errors: [] });
    env.fs.files.set(`${W}/.orch/out/result.json`, '{"status":"finished"}');
    const r = await readSessionFiles(env.ctx, h, W, makeFinish());
    expect(r.file).toEqual({ state: 'invalid', result_status: null, verdict: null });
    expect(r.errors[0]).toBe('$.status: not in enum [done, blocked, needs_input]');
    expect([...env.fs.files.keys()].some((k) => k.includes('/results/'))).toBe(false);
  });
  it('a blocked result is valid and is copied too', async () => {
    const { env, h } = setup();
    env.fs.files.set(`${W}/.orch/out/result.json`, JSON.stringify({ ...good, status: 'blocked' }));
    const r = await readSessionFiles(env.ctx, h, W, makeFinish());
    expect(r.file.result_status).toBe('blocked');
    expect(env.fs.files.has(env.deps.paths.resultFile('r-000001', 2, 1))).toBe(true);
  });
});
describe('readSessionFiles (qa and planner)', () => {
  it('qa verdict file', async () => {
    const { env, h } = setup('qa');
    env.fs.files.set(`${W}/.orch/out/verdict.json`, JSON.stringify(verdict));
    expect(await readSessionFiles(env.ctx, h, W, makeFinish())).toEqual({ file: { state: 'valid', result_status: null, verdict: 'pass' }, result: null, verdict, planner_json: null, errors: [] });
    env.fs.files.set(`${W}/.orch/out/verdict.json`, '{"verdict":"maybe"}');
    expect((await readSessionFiles(env.ctx, h, W, makeFinish())).file.state).toBe('invalid');
    env.fs.files.delete(`${W}/.orch/out/verdict.json`);
    expect((await readSessionFiles(env.ctx, h, W, makeFinish())).file.state).toBe('missing');
  });
  it('plan_review: valid when the fenced json block is {gaps, ok}; planner_json carries the parsed value', async () => {
    const { env } = setup('planner');
    const h = makeHandle(env, 's_00000001', { kind: 'plan_review' });
    const f = (t: string | null) => makeFinish({ summary: makeSummary({ final_text: t }) });
    const ok = await readSessionFiles(env.ctx, h, W, f('Review:\n```json\n{"gaps":[],"ok":true}\n```\n'));
    expect(ok.file).toEqual({ state: 'valid', result_status: null, verdict: null });
    expect(ok.planner_json).toEqual({ gaps: [], ok: true });
    const bad = await readSessionFiles(env.ctx, h, W, f('```json\n{"x":1}\n```'));
    expect(bad.file.state).toBe('invalid');
    expect(bad.errors.length).toBeGreaterThan(0);
  });
  it('planner: no text is missing, no json block is invalid, a plan without tasks is invalid', async () => {
    const { env, h } = setup('planner');
    const f = (t: string | null) => makeFinish({ summary: makeSummary({ final_text: t }) });
    expect((await readSessionFiles(env.ctx, h, W, f(null))).file.state).toBe('missing');
    const none = await readSessionFiles(env.ctx, h, W, f('no block here'));
    expect(none.file.state).toBe('invalid');
    expect(none.errors).toEqual(['no fenced json block']);
    expect(none.planner_json).toBeNull();
    const empty = await readSessionFiles(env.ctx, h, W, f('```json\n{"tasks":[]}\n```'));
    expect(empty.file.state).toBe('invalid');
    expect(empty.planner_json).toEqual({ tasks: [] });
  });
});
describe('computeLimitMessage', () => {
  const err = (text: string, isError = true) => makeFinish({ summary: makeSummary({ result: { type: 'result', subtype: 'success', is_error: isError, result_text: text, num_turns: 1, stop_reason: null, terminal_reason: null, duration_ms: 1, permission_denials: [], api_error_status: null, errors: [] } }) });
  it('parses the result text of an error result and computes the reset time', () => {
    const env = createTestEnv();
    env.usage.overrides.parseLimitMessage = (t: string) => (t.includes('limit') ? ({ kind: 'session' } as never) : null);
    env.usage.overrides.computeLimitUntil = () => 1800003600000;
    expect(computeLimitMessage(env.ctx, err('5-hour limit reached'))).toEqual({ resets_at: 1800003600000 });
  });
  it('is null for a non-error result, an unparsable text, or no result at all; resets_at null when no time can be computed', () => {
    const env = createTestEnv();
    env.usage.overrides.parseLimitMessage = (t: string) => (t.includes('limit') ? ({ kind: 'session' } as never) : null);
    expect(computeLimitMessage(env.ctx, err('limit reached', false))).toBeNull();
    expect(computeLimitMessage(env.ctx, err('some other error'))).toBeNull();
    expect(computeLimitMessage(env.ctx, makeFinish())).toBeNull();
    expect(computeLimitMessage(env.ctx, err('limit reached'))).toEqual({ resets_at: null });
  });
});
