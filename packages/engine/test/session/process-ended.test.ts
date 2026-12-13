import { describe, it, expect, vi } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { writeSessionEnd, DEFAULT_SESSION_END } from '../../src/session-end-file';
import { processEnded } from '../../src/process-ended';

const planner = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('../../src/process-planner-ended', () => ({ processPlannerEnded: async (_ctx: unknown, s: { id: string }) => { planner.calls.push(s.id); } }));

const result = (o = {}) => JSON.stringify({ status: 'done', summary: 'Did it', files_changed: [], notes_for_memory: ['use pnpm'], open_questions: [], assumptions: [], ...o });
function setup(role: 'builder' | 'qa', taskState: string, sess: object = {}, taskOver: object = {}) {
  const env = createTestEnv();
  seedWorld(env.db); seedRun(env.db);
  seedTask(env.db, { n: 1, state: taskState as never, ...taskOver });
  seedSession(env.db, { role, state: 'ended', outcome: 'done', exit_reason: 'exited', result_status: role === 'builder' ? 'done' : null, verdict: role === 'qa' ? 'pass' : null, ended_at: 1800000000000, profile_id: role === 'qa' ? 'pf_000002' : 'pf_000001', ...sess });
  return env;
}
const vfile = (env: ReturnType<typeof createTestEnv>, v: object) => env.fs.files.set(`${env.deps.paths.taskWorktree('r-000001.t1')}/.orch/out/verdict.json`, JSON.stringify(v));
describe('processEnded (builder)', () => {
  it('done/done -> build_done: task checking, session closed, memory notes appended with a memory.note_added event, kick', async () => {
    const env = setup('builder', 'building');
    env.fs.files.set(env.deps.paths.resultFile('r-000001', 1, 0), result());
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('checking');
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.memory.notes.map((n) => n.text)).toEqual(['use pnpm']);
    expect(env.db.tables.events.filter((e) => e.kind === 'memory.note_added').length).toBe(1);
    expect(env.kicks.count).toBeGreaterThan(0);
  });
  it('done with blocked status -> result_blocked: needs_you with the Blocked message', async () => {
    const env = setup('builder', 'building', { result_status: 'blocked' });
    env.fs.files.set(env.deps.paths.resultFile('r-000001', 1, 0), result({ status: 'blocked', summary: 'Cannot find the API' }));
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'needs_you', needs_reason: 'blocked', last_failure: 'Blocked: Cannot find the API' });
  });
  it('incomplete with an invalid file -> free format retry (scenario 15), then a counted attempt', async () => {
    const env = setup('builder', 'building', { outcome: 'incomplete', result_status: null });
    await writeSessionEnd(env.ctx, 'r-000001', 's_00000001', { ...DEFAULT_SESSION_END, file_state: 'invalid', file_errors: ['$.status: not in enum [done, blocked, needs_input]'] });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', format_retries: 1, attempt: 0, last_failure: 'Your result file was invalid: $.status: not in enum [done, blocked, needs_input]' });
    env.db.tables.tasks.get('r-000001.t1')!.state = 'building';
    seedSession(env.db, { role: 'builder', state: 'ended', outcome: 'incomplete', exit_reason: 'exited', ended_at: 1800000000001 });
    await writeSessionEnd(env.ctx, 'r-000001', 's_00000002', { ...DEFAULT_SESSION_END, file_state: 'invalid', file_errors: ['$.status: bad'] });
    await processEnded(env.ctx, 's_00000002');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', format_retries: 1, attempt: 1, last_failure: 'Your result file was invalid: $.status: bad' });
  });
  it('limit_hit -> build_limit: the limit from the end file is applied (scenario 7)', async () => {
    const env = setup('builder', 'building', { outcome: 'limit_hit', result_status: null });
    await writeSessionEnd(env.ctx, 'r-000001', 's_00000001', { ...DEFAULT_SESSION_END, limit: { resets_at: 1800003600000, account_id: 'a_000001' } });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', wait_reason: 'limit', wait_until: 1800003600000 });
    expect(env.db.tables.accounts.get('a_000001')!.limit_until).toBe(1800003600000);
  });
  it('permission_blocked -> needs_you with the denied tool names', async () => {
    const env = setup('builder', 'building', { outcome: 'permission_blocked', result_status: null });
    await writeSessionEnd(env.ctx, 'r-000001', 's_00000001', { ...DEFAULT_SESSION_END, denials: [{ tool_name: 'Bash', tool_use_id: 't' }] });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'needs_you', needs_reason: 'permission_blocked', last_failure: 'Permission denied for: Bash.' });
  });
});
describe('processEnded (settle only and reaped)', () => {
  it('a session the controls already ended (killed_*) is only settled', async () => {
    const env = setup('builder', 'cancelled', { outcome: 'crashed', exit_reason: 'killed_cancel' });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
  });
  it('a stale session (task no longer building) is only settled; unknown or non-ended sessions are ignored', async () => {
    const env = setup('builder', 'ready');
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    const e2 = setup('builder', 'building', { state: 'running' });
    await processEnded(e2.ctx, 's_00000001');
    await processEnded(e2.ctx, 's_00000099');
    expect(e2.db.tables.sessions.get('s_00000001')!.state).toBe('running');
  });
  it('is idempotent: a second call does nothing', async () => {
    const env = setup('builder', 'building');
    env.fs.files.set(env.deps.paths.resultFile('r-000001', 1, 0), result());
    await processEnded(env.ctx, 's_00000001');
    const n = env.db.tables.events.length;
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.events.length).toBe(n);
  });
  it('scenario 9: a reaped builder -> build_reaped, free while at most 5 reaped sessions, no counter change', async () => {
    const env = setup('builder', 'building', { outcome: 'crashed', exit_reason: 'reaped' });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', attempt: 0, infra_attempt: 0, last_failure: 'Session was interrupted by a service restart.' });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
  });
  it('the sixth reaped session of a task costs one infra attempt', async () => {
    const env = setup('builder', 'building', { outcome: 'crashed', exit_reason: 'reaped' });
    for (let i = 0; i < 5; i++) seedSession(env.db, { state: 'closed', outcome: 'crashed', exit_reason: 'reaped', ended_at: 1 });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 1 });
  });
  it('a planner session is handed to processPlannerEnded', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db, { state: 'planning' });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'ended', outcome: 'done', exit_reason: 'exited' });
    await processEnded(env.ctx, 's_00000001');
    expect(planner.calls).toEqual(['s_00000001']);
  });
});
describe('processEnded (reaped planner)', () => {
  it('a reaped planner session is only settled: processPlannerEnded is not called', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db, { state: 'planning' });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'ended', outcome: 'crashed', exit_reason: 'reaped' });
    const before = planner.calls.length;
    await processEnded(env.ctx, 's_00000001');
    expect(planner.calls.length).toBe(before);
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('planning');
  });
});
describe('processEnded (qa)', () => {
  it('pass -> qa_pass: findings recorded, qa.verdict event, task merging, session closed', async () => {
    const env = setup('qa', 'qa');
    vfile(env, { verdict: 'pass', summary: 'Looks good', findings: [], tests_added: ['test/a.test.ts'] });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('merging');
    expect(env.db.tables.events.find((e) => e.kind === 'qa.verdict')!.payload).toEqual({ verdict: 'pass', summary: 'Looks good', finding_count: 0, attempt: 0 });
    expect(env.git.callsOf('finalCommit')[0]!.args).toEqual(['r-000001.t1', 'qa: add tests for t1', true]);
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
  });
  it('a pass with a high finding is a failure (scenario 4): qa_fail, ready, attempt 1, findings in last_failure', async () => {
    const env = setup('qa', 'qa');
    vfile(env, { verdict: 'pass', summary: 'ok', findings: [{ severity: 'high', file: 'src/a.ts', line: 12, reason: 'Missing null check' }], tests_added: [] });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', attempt: 1, last_failure: 'QA review failed. Fix these findings:\n- [high] src/a.ts:12 Missing null check' });
    expect(env.db.tables.findings.length).toBe(1);
  });
  it('a failed QA scope gate becomes qa_fail with the synthetic finding', async () => {
    const env = setup('qa', 'qa');
    vfile(env, { verdict: 'pass', summary: 'ok', findings: [], tests_added: [] });
    env.db.tx((t) => { t.insertCheckResult({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: null, attempt: 0, kind: 'scope', check_id: 'scope', label: 'Scope', status: 'pass', exit_code: null, duration_ms: 1, output_tail: 'tip:' + 'f'.repeat(40), created_at: 1 }); });
    env.git.results.diffStatusSince = [{ status: 'M', path: 'src/a.ts' }];
    env.exit.overrides.qaScopeCheck = () => ({ kind: 'scope', check_id: 'qa_scope', label: 'QA scope', status: 'fail', exit_code: null, duration_ms: 0, output_tail: 'bad' });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    expect(env.db.tables.findings[0]).toMatchObject({ severity: 'high', file: 'src/a.ts', line: null, reason: 'QA changed a file outside the allowed test globs' });
  });
  it('a reaped qa session -> qa_reaped: the task stays in qa', async () => {
    const env = setup('qa', 'qa', { outcome: 'crashed', exit_reason: 'reaped', verdict: null });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'qa', infra_attempt: 0 });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
  });
  it('qa crashed three times goes to needs_you infra_exhausted; limit keeps qa with a limit wait', async () => {
    const env = setup('qa', 'qa', { outcome: 'limit_hit', verdict: null });
    await writeSessionEnd(env.ctx, 'r-000001', 's_00000001', { ...DEFAULT_SESSION_END, limit: { resets_at: 1800003600000, account_id: 'a_000002' } });
    await processEnded(env.ctx, 's_00000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'qa', wait_reason: 'limit', wait_until: 1800003600000 });
    const e2 = setup('qa', 'qa', { outcome: 'crashed', exit_reason: 'exited', verdict: null }, { infra_attempt: 2 });
    await processEnded(e2.ctx, 's_00000001');
    expect(e2.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'needs_you', needs_reason: 'infra_exhausted' });
  });
});
