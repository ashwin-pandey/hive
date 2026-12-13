import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { buildQaVars } from '../../src/prompt-vars/build-qa-vars';

const g = JSON.parse(readFileSync(fileURLToPath(new URL('../../prompts/examples/qa.vars.json', import.meta.url)), 'utf8')).vars as Record<string, string>;
const contract = { scope: { allow: ['src/routes/items.ts', 'test/items-routes.test.ts'], deny: ['.github/**', 'pnpm-lock.yaml'] }, protected: [], creates: ['test/items-routes.test.ts'], allow_empty: false,
  checks: [{ id: 'unit', label: 'Run test/items-routes.test.ts', argv: ['pnpm', 'exec', 'vitest', 'run', 'test/items-routes.test.ts'], expect: { exit: 0 }, timeout_s: 120 }, { id: 'all', label: 'Whole suite still passes', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }] };
const row = (id: string, status: 'pass' | 'fail', exit_code: number, duration_ms: number, output_tail = '', attempt = 0, kind: 'contract' | 'scope' = 'contract') => ({ run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t4', session_id: null, attempt, kind, check_id: id, label: id, status, exit_code, duration_ms, output_tail, created_at: 1 }) as never;

async function setup() {
  const env = createTestEnv();
  seedWorld(env.db);
  seedRun(env.db, { id: 'r-4kx9m2' });
  seedTask(env.db, { n: 4, run_id: 'r-4kx9m2', state: 'qa', title: 'Items routes', description: g.task_description!, contract_json: JSON.stringify(contract) });
  seedSession(env.db, { run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t4', role: 'qa', profile_id: 'pf_000002', state: 'starting' });
  env.db.tx((t) => { t.insertCheckResult(row('scope', 'pass', 0, 5, 'tip:abc', 0, 'scope')); t.insertCheckResult(row('unit', 'pass', 0, 2100)); t.insertCheckResult(row('all', 'pass', 0, 14800)); t.insertCheckResult(row('unit', 'fail', 1, 1000, 'old attempt', 1)); });
  env.git.results.diffNames = ['src/routes/items.ts', 'test/items-routes.test.ts'];
  env.fs.files.set(env.deps.paths.resultFile('r-4kx9m2', 4, 0), JSON.stringify({ status: 'done', summary: 'Implemented GET /items, GET /items/:id and POST /items on top of createItemRepository. Added 5 route tests.', files_changed: [], notes_for_memory: [], open_questions: [], assumptions: ['POST returns 201 with the created item.', 'Unknown id returns 404.'] }));
  await env.memory.appendNotes('r-4kx9m2', 's_k3m9q2xa', ['validateItem trims the name before checking it is empty.']);
  await env.memory.appendNotes('r-4kx9m2', 's_p7d2n4ce', ['Tests import from ../src/... without file extensions.']);
  return env;
}
describe('buildQaVars', () => {
  it('matches the golden qa.vars.json exactly', async () => {
    const env = await setup();
    expect(await buildQaVars(env.ctx, makeHandle(env, 's_00000001'), g.universal_instructions!)).toEqual(g);
    expect(env.git.callsOf('diffNames')[0]!.args).toEqual(['r-4kx9m2.t4']);
  });
  it('failed checks list the last 20 output lines indented by two spaces; only contract and fast_test checks of this attempt count', async () => {
    const env = await setup();
    const out = Array.from({ length: 25 }, (_v, i) => `line ${i + 1}`).join('\n');
    env.db.tables.checks.length = 0;
    env.db.tx((t) => { t.insertCheckResult(row('unit', 'fail', 1, 1500, out)); t.insertCheckResult(row('scope', 'pass', 0, 5, 'tip:abc', 0, 'scope')); t.insertCheckResult(row('late', 'pass', 0, 100, '', 1)); });
    const v = await buildQaVars(env.ctx, makeHandle(env, 's_00000001'), 'U');
    const lines = v.check_results!.split('\n');
    expect(lines[0]).toBe('- unit: fail (exit 1, 1.5 s)');
    expect(lines.length).toBe(21);
    expect(lines[1]).toBe('  line 6');
    expect(lines[20]).toBe('  line 25');
  });
  it('gives (none) for no checks, no changed files and no builder result', async () => {
    const env = await setup();
    env.db.tables.checks.length = 0;
    env.git.results.diffNames = [];
    env.fs.files.clear();
    const v = await buildQaVars(env.ctx, makeHandle(env, 's_00000001'), 'U');
    expect(v.check_results).toBe('(none)');
    expect(v.changed_files).toBe('(none)');
    expect(v.builder_summary).toBe('(none)');
  });
  it('a result without assumptions ends with Assumptions: and (none)', async () => {
    const env = await setup();
    env.fs.files.set(env.deps.paths.resultFile('r-4kx9m2', 4, 0), JSON.stringify({ status: 'done', summary: 'Did it.', files_changed: [], notes_for_memory: [], open_questions: [], assumptions: [] }));
    expect((await buildQaVars(env.ctx, makeHandle(env, 's_00000001'), 'U')).builder_summary).toBe('Did it.\nAssumptions:\n(none)');
  });
  it('returns exactly the 16 qa variables', async () => {
    const env = await setup();
    expect(Object.keys(await buildQaVars(env.ctx, makeHandle(env, 's_00000001'), 'U')).sort()).toEqual(['allow_empty', 'attempt', 'builder_summary', 'changed_files', 'check_results', 'checks', 'creates', 'memory_notes', 'qa_test_globs', 'run_id', 'scope_allow', 'task_description', 'task_id', 'task_n', 'task_title', 'universal_instructions']);
  });
});
