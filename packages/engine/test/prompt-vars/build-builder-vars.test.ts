import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { seedRun, seedTask, seedSession, seedWorld, seedDep } from '../../src/testing/seed';
import { buildBuilderVars } from '../../src/prompt-vars/build-builder-vars';

const load = (n: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../prompts/examples/${n}.vars.json`, import.meta.url)), 'utf8')).vars as Record<string, string>;
const contract = { scope: { allow: ['src/routes/items.ts', 'test/items-routes.test.ts'], deny: ['.github/**', 'pnpm-lock.yaml'] }, protected: ['vitest.config.ts', 'tsconfig.json', '.github/**', 'test/health.test.ts', 'test/items.test.ts'], creates: ['test/items-routes.test.ts'], allow_empty: false,
  checks: [{ id: 'unit', label: 'Run test/items-routes.test.ts', argv: ['pnpm', 'exec', 'vitest', 'run', 'test/items-routes.test.ts'], expect: { exit: 0 }, timeout_s: 120 }, { id: 'all', label: 'Whole suite still passes', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }] };
const res = (summary: string) => JSON.stringify({ status: 'done', summary, files_changed: [], notes_for_memory: [], open_questions: [], assumptions: [] });

async function setup(taskOver = {}) {
  const env = createTestEnv();
  const g = load('builder');
  seedWorld(env.db);
  seedRun(env.db, { id: 'r-4kx9m2', goal: g.goal! });
  seedTask(env.db, { n: 1, run_id: 'r-4kx9m2', state: 'merged', title: 'Item model and validation' });
  seedTask(env.db, { n: 2, run_id: 'r-4kx9m2', state: 'merged', title: 'In-memory item repository' });
  seedTask(env.db, { n: 4, run_id: 'r-4kx9m2', state: 'building', title: 'Items routes', phase: 'API', description: g.task_description!, contract_json: JSON.stringify(contract), ...taskOver });
  seedDep(env.db, 4, 1, 'r-4kx9m2'); seedDep(env.db, 4, 2, 'r-4kx9m2');
  seedSession(env.db, { run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t4', state: 'starting' });
  env.fs.files.set(env.deps.paths.resultFile('r-4kx9m2', 1, 0), res('Added Item type and validateItem; rejects empty name and negative quantity.'));
  env.fs.files.set(env.deps.paths.resultFile('r-4kx9m2', 2, 0), res("createItemRepository() with add, get, list, remove; add() calls validateItem."));
  await env.memory.appendNotes('r-4kx9m2', 's_k3m9q2xa', ['validateItem trims the name before checking it is empty.']);
  await env.memory.appendNotes('r-4kx9m2', 's_p7d2n4ce', ['Tests import from ../src/... without file extensions.']);
  return { env, g, h: makeHandle(env, 's_00000001') };
}
describe('buildBuilderVars', () => {
  it('matches the golden builder.vars.json exactly', async () => {
    const { env, g, h } = await setup();
    expect(await buildBuilderVars(env.ctx, h, g.universal_instructions!)).toEqual(g);
  });
  it('the merge-conflict variant uses mergeConflictInstruction and the stored last_failure', async () => {
    const { env, h } = await setup({ last_failure: 'Merge of orch/r-4kx9m2/t4 into orch/r-4kx9m2/run conflicted in: src/routes/items.ts' });
    const g = load('builder-merge-conflict');
    const vars = await buildBuilderVars(env.ctx, { ...h, was_merge_conflict: true }, g.universal_instructions ?? load('builder').universal_instructions!);
    expect(vars.merge_instruction).toBe(g.merge_instruction);
    expect(vars.previous_failure).toBe(g.previous_failure);
  });
  it('attempt is attempt + 1, guidance and phase fall back to (none), skipped dependencies are marked', async () => {
    const { env } = await setup({ attempt: 2, guidance: 'Use a smaller change', phase: '' });
    env.db.tables.tasks.get('r-4kx9m2.t2')!.state = 'skipped';
    env.db.tables.tasks.get('r-4kx9m2.t1')!.state = 'cancelled';
    const h = makeHandle(env, 's_00000001');
    const v = await buildBuilderVars(env.ctx, h, 'U');
    expect(v.attempt).toBe('3');
    expect(v.max_attempts).toBe('3');
    expect(v.user_guidance).toBe('Use a smaller change');
    expect(v.phase).toBe('(none)');
    expect(v.dependency_summaries).toBe('- t2 In-memory item repository: (skipped)');
  });
  it('dependency summaries are cut to 300 characters and a task without dependencies gives (none)', async () => {
    const { env } = await setup();
    env.fs.files.set(env.deps.paths.resultFile('r-4kx9m2', 1, 1), res('x'.repeat(500)));
    const v = await buildBuilderVars(env.ctx, makeHandle(env, 's_00000001'), 'U');
    expect(v.dependency_summaries!.split('\n')[0]).toBe('- t1 Item model and validation: ' + 'x'.repeat(300));
    env.db.tables.taskDeps.length = 0;
    expect((await buildBuilderVars(env.ctx, makeHandle(env, 's_00000001'), 'U')).dependency_summaries).toBe('(none)');
  });
  it('returns exactly the 21 builder variables of the prompt table', async () => {
    const { env, h } = await setup();
    const keys = Object.keys(await buildBuilderVars(env.ctx, h, 'U')).sort();
    expect(keys).toEqual(['allow_empty', 'attempt', 'checks', 'creates', 'dependency_summaries', 'goal', 'max_attempts', 'memory_notes', 'merge_instruction', 'phase', 'previous_failure', 'protected_globs', 'run_id', 'scope_allow', 'scope_deny', 'task_description', 'task_id', 'task_n', 'task_title', 'universal_instructions', 'user_guidance']);
  });
});
