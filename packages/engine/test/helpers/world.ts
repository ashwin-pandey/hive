import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Config, EngineApi, Logger } from '@orch/core/ports';
import type { Account, EventRow, Plan, PlanTask, Profile, Run, RunId, RunState, Task, TaskDep, TaskId, TaskState } from '@orch/core/types';
import { createDb, type StoreDb } from '@orch/store/create-db';
import { makeRealGit, type RealGit } from '../../../git/test/helpers/real-git';
import { createFakeClock, type FakeClock } from '../../src/testing/fake-clock';
import { createFakeTimers } from '../../src/testing/fake-timers';
import { createNodePorts } from '../../src/node-ports/create-node-ports';
import { createNodeTimers, type NodeTimers } from '../../src/node-ports/create-node-timers';
import { composeEngineDeps } from '../../src/node-ports/compose-engine-deps';
import { loadPromptData } from '../../src/node-ports/load-prompt-data';
import { createEngine } from '../../src/create-engine';
import { makeOrchPaths } from '@orch/core/make-orch-paths';

export interface WorldOptions { tasks?: number; deps?: Array<[number, number]>; fastTest?: string[]; budget?: number }
export interface World {
  rg: RealGit; db: StoreDb; engine: EngineApi; clock: FakeClock; runId: RunId; scenariosDir: string;
  accountIds: { a1: string; a2: string }; profileIds: { pf_a: string; pf_b: string };
  taskId(n: number): TaskId; task(n: number): Task; taskState(n: number): TaskState; runState(): RunState;
  events(kind?: string): EventRow[];
  writeScenario(name: string, steps: object[]): void;
  useScenario(which: 'a1' | 'a2' | 'both', name: string): void;
  hold(): void; release(): void; sleepForTest(ms: number): Promise<void>;
  start(): Promise<void>; stop(): Promise<void>;
  step(): Promise<void>; until(pred: () => boolean, maxSteps?: number): Promise<void>;
  cleanup(): Promise<void>;
}

const T0 = 1800000000000;
const RUN_ID: RunId = 'r-4kx9m2';

function scenarioSteps(verdict: object): object[] {
  const write = (path: string, content: unknown): object => ({ op: 'write_file', path, content });
  return [
    { op: 'emit', event: { type: 'init', provider_session_id: 'fake-${SESSION_ID}', model: 'fake-model', cwd: '/fake', permission_mode: 'dontAsk', claude_code_version: 'fake-1' } },
    write('src/${TASK_ID}.ts', "export const id = '${TASK_ID}';\n"),
    write('.orch/out/result.json', { status: 'done', summary: 'Implemented the task.', files_changed: ['src/${TASK_ID}.ts'], notes_for_memory: [], open_questions: [], assumptions: [] }),
    write('.orch/out/verdict.json', verdict),
    { op: 'emit', event: { type: 'usage', model: 'fake-model', input_tokens: 100, cache_creation_tokens: 0, cache_read_tokens: 900, output_tokens: 50, cost_usd: 0.001 } },
    { op: 'emit', event: { type: 'result', subtype: 'success', is_error: false, result_text: 'DONE', num_turns: 3, stop_reason: 'end_turn', terminal_reason: 'completed', duration_ms: 1500, permission_denials: [], api_error_status: null, errors: [] } },
    { op: 'exit', code: 0 },
  ];
}

export async function createWorld(opts: WorldOptions = {}): Promise<World> {
  const tasks = opts.tasks ?? 1;
  const depPairs = opts.deps ?? [];
  const fastTest = opts.fastTest ?? ['sh', '-c', 'exit 0'];
  const budget = opts.budget ?? 10 + 3 * tasks;

  const rg = await makeRealGit();
  const home = rg.home;
  await rg.prepare();

  const repoRoot = resolve(process.cwd(), '../..');
  const config = JSON.parse(readFileSync(join(repoRoot, 'packages/core/src/config.defaults.json'), 'utf8')) as Config;
  config.home = home;

  const nodePorts = createNodePorts();
  const clock = createFakeClock(T0);
  const fakeTimers = createFakeTimers();
  const timers: NodeTimers & { fire(): boolean } = {
    setTimeout: (fn, ms) => fakeTimers.setTimeout(fn, ms),
    setInterval: createNodeTimers().setInterval,
    fire: () => fakeTimers.fire(),
  };
  const lines: string[] = [];
  const mk = (level: string) => (msg: string, fields?: Record<string, string | number | boolean | null>): void => {
    lines.push(`${level} ${msg}${fields ? ' ' + JSON.stringify(fields) : ''}`);
  };
  const log: Logger = { debug: mk('debug'), info: mk('info'), warn: mk('warn'), error: mk('error') };

  let gate: Promise<void> | null = null;
  let openGate: (() => void) | null = null;
  const sleep = (_ms: number): Promise<void> => gate ?? Promise.resolve();
  const hold = (): void => {
    if (gate !== null) return;
    gate = new Promise<void>((r) => { openGate = r; });
  };
  const release = (): void => {
    openGate?.();
    gate = null;
    openGate = null;
  };

  const db = createDb(home + '/orch.db');
  const prompts = await loadPromptData({
    fs: nodePorts.fs,
    promptsDir: join(repoRoot, 'packages/engine/prompts'),
    specPath: join(repoRoot, 'docs/foundation/prompt-spec.md'),
  });
  const deps = composeEngineDeps({
    db, clock, rng: nodePorts.rng, fs: nodePorts.fs, exec: nodePorts.exec, log, timers, sleep, config,
    paths: makeOrchPaths(home),
    processEnv: { PATH: rg.binDir + ':' + process.env.PATH, HOME: rg.base + '/userhome' },
    execDir: dirname(process.execPath),
    claudeBin: '/usr/local/bin/claude',
    scenariosDir: home + '/scenarios',
    scratchDir: home + '/scratch',
    remoteUrl: () => rg.origin.url,
    prompts,
  });
  const engine = createEngine(deps);

  // Seed.
  const accountIds = { a1: 'a_4kx9m2', a2: 'a_4kx9m3' };
  const profileIds = { pf_a: 'pf_7bq2zc', pf_b: 'pf_7bq2zd' };
  const configDir = (id: string): string => `${home}/accounts/${id}/claude`;
  for (const id of [accountIds.a1, accountIds.a2]) mkdirSync(configDir(id), { recursive: true });
  const taskId = (n: number): TaskId => `${RUN_ID}.t${n}`;
  const contract = JSON.stringify({
    scope: { allow: ['src/**'], deny: [] }, protected: ['package.json'], creates: [], allow_empty: false,
    checks: [{ id: 'src', label: 'src exists', argv: ['test', '-d', 'src'], expect: { exit: 0 }, timeout_s: 60 }],
  });
  const waiting = new Set(depPairs.map(([n]) => n));
  const planTasks: PlanTask[] = [];
  const taskRows: Task[] = [];
  for (let n = 1; n <= tasks; n++) {
    planTasks.push({
      n, title: `task ${n}`, phase: '', description: `do task ${n}`, deps: depPairs.filter(([a]) => a === n).map(([, b]) => b),
      owns_shared: [], contract: JSON.parse(contract) as PlanTask['contract'],
    });
    taskRows.push({
      id: taskId(n), run_id: RUN_ID, n, title: `task ${n}`, phase: '', description: `do task ${n}`, contract_json: contract,
      state: waiting.has(n) ? 'blocked' : 'ready', wait_reason: null, wait_until: null, needs_reason: null,
      attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, last_failure: null, guidance: null,
      branch: null, base_sha: null, merged_sha: null, created_at: T0, updated_at: T0,
    });
  }
  const depRows: TaskDep[] = depPairs.map(([n, m]) => ({ task_id: taskId(n), depends_on: taskId(m) }));
  const account = (id: string, label: string): Account => ({
    id: id as Account['id'], provider: 'fake', label, config_dir: configDir(id), command: null, state: 'connected',
    max_sessions_per_5h: null, limit_until: null, five_hour_utilization: null, five_hour_resets_at: null,
    seven_day_utilization: null, seven_day_resets_at: null, rate_status: null, rate_updated_at: null, created_at: T0,
  });
  const profile = (id: string, accountId: string, label: string, model: Profile['model'], maxParallel: number): Profile => ({
    id: id as Profile['id'], account_id: accountId as Profile['account_id'], label, model, roles: ['builder', 'qa'],
    max_parallel: maxParallel, state: 'active', created_at: T0,
  });
  const run: Run = {
    id: RUN_ID, repo: 'o/n', base_branch: 'main', run_branch: `orch/${RUN_ID}/run`, goal: 'g', project_kind: 'existing',
    state: 'running', pause_reason: null, ticket: null, preset: 'strict', session_budget: budget, fast_test: fastTest,
    fix_rounds: 0, pr_url: null, guidance: null, created_at: T0, updated_at: T0, approved_at: T0, finished_at: null,
  };
  const plan: Plan = { id: `${RUN_ID}.v1`, run_id: RUN_ID, version: 1, body: { tasks: planTasks }, created_at: T0, approved_at: T0 };
  db.tx((tx) => {
    tx.insertAccount(account(accountIds.a1, 'A1'));
    tx.insertAccount(account(accountIds.a2, 'A2'));
    tx.insertProfile(profile(profileIds.pf_a, accountIds.a1, 'A1 haiku', 'haiku', 2));
    tx.insertProfile(profile(profileIds.pf_b, accountIds.a2, 'A2 sonnet', 'sonnet', 1));
    tx.insertRun(run);
    tx.insertPlan(plan);
    tx.insertTasks(taskRows);
    if (depRows.length > 0) tx.insertTaskDeps(depRows);
  });

  // Scenarios.
  const scenariosDir = home + '/scenarios';
  mkdirSync(scenariosDir, { recursive: true });
  const fixturesDir = join(repoRoot, 'packages/adapters/fixtures/fake-scenarios');
  for (const f of readdirSync(fixturesDir)) {
    if (f.endsWith('.jsonl')) copyFileSync(join(fixturesDir, f), join(scenariosDir, f));
  }
  const writeScenario = (name: string, steps: object[]): void => {
    writeFileSync(join(scenariosDir, name + '.jsonl'), steps.map((s) => JSON.stringify(s)).join('\n') + '\n');
  };
  writeScenario('pass', scenarioSteps({ verdict: 'pass', summary: 'Looks good.', findings: [], tests_added: [] }));
  writeScenario('qa_fail', scenarioSteps({
    verdict: 'fail', summary: 'Needs work.',
    findings: [{ severity: 'medium', file: 'src/x.ts', line: 12, reason: 'Missing edge case.' }], tests_added: [],
  }));

  let stopped = false;
  const taskIdsText = (): string => {
    const states: string[] = [];
    for (let n = 1; n <= tasks; n++) states.push(db.read.getTask(taskId(n))?.state ?? 'missing');
    return states.join(',');
  };
  const runState = (): RunState => {
    const r = db.read.getRun(RUN_ID);
    if (r === null) throw new Error('run missing');
    return r.state;
  };
  const step = async (): Promise<void> => {
    clock.advance(1000);
    fakeTimers.fire();
    await new Promise<void>((r) => setTimeout(r, 30));
  };

  return {
    rg, db, engine, clock, runId: RUN_ID, scenariosDir, accountIds, profileIds,
    taskId,
    task: (n) => {
      const t = db.read.getTask(taskId(n));
      if (t === null) throw new Error(`task ${n} missing`);
      return t;
    },
    taskState: (n) => {
      const t = db.read.getTask(taskId(n));
      if (t === null) throw new Error(`task ${n} missing`);
      return t.state;
    },
    runState,
    events: (kind) => {
      const all = db.read.listEventsAfter({ after: 0, limit: 100000 });
      return kind === undefined ? all : all.filter((e) => e.kind === kind);
    },
    writeScenario,
    useScenario: (which, name) => {
      const ids = which === 'both' ? [accountIds.a1, accountIds.a2] : [accountIds[which]];
      for (const id of ids) writeFileSync(join(configDir(id), 'scenario.txt'), name + '\n');
    },
    hold, release, sleepForTest: sleep,
    start: () => engine.start(),
    stop: async () => {
      stopped = true;
      await engine.stop();
    },
    step,
    until: async (pred, maxSteps = 1500) => {
      for (let i = 0; i < maxSteps; i++) {
        if (pred()) return;
        await step();
      }
      if (pred()) return;
      throw new Error(`until: gave up after ${maxSteps} steps; run=${runState()} tasks=[${taskIdsText()}]`);
    },
    cleanup: async () => {
      release();
      if (!stopped) {
        try { await engine.stop(); } catch { /* ignore */ }
      }
      try { db.close(); } catch { /* ignore */ }
      rg.cleanup();
    },
  };
}
