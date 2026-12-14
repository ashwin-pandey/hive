import type { Config, EngineDeps, Rng } from '@orch/core/ports';
import { makeOrchPaths } from '@orch/core/make-orch-paths';
import { createEngineState } from '../engine-state';
import type { EngineCtx, EngineState, ProcessOps } from '../engine-state';
import { createFakeDb } from './fake-db';
import type { FakeDb } from './fake-db';
import { createFakeClock } from './fake-clock';
import type { FakeClock } from './fake-clock';
import { createFakeRng } from './fake-rng';
import { createFakeFs } from './fake-fs';
import type { FakeFs } from './fake-fs';
import { createFakeExec } from './fake-exec';
import type { FakeExec } from './fake-exec';
import { createFakeLog } from './fake-log';
import type { FakeLog } from './fake-log';
import { createFakeTimers } from './fake-timers';
import type { FakeTimers } from './fake-timers';
import { createFakeAdapter } from './fake-adapter';
import type { FakeAdapter } from './fake-adapter';
import { createFakeGit } from './fake-git';
import type { FakeGit } from './fake-git';
import { createFakeExit } from './fake-exit';
import type { FakeExit } from './fake-exit';
import { createFakePolicy } from './fake-policy';
import type { FakePolicy } from './fake-policy';
import { createFakeMemory } from './fake-memory';
import type { FakeMemory } from './fake-memory';
import { createFakeUsage } from './fake-usage';
import type { FakeUsage } from './fake-usage';
import { createFakePrompts } from './fake-prompts';
import type { FakePrompts } from './fake-prompts';
import { createFakeProc } from './fake-proc';
import type { FakeProc } from './fake-proc';

/** One call to `apply` (or `apply.later`) made by an effect, in call order. */
export interface NestedCall {
  kind: 'task' | 'run' | 'session';
  id: string;
  event: string;
  expected_from: string;
  params: unknown;
  later: boolean;
}

export interface TestEnv {
  deps: EngineDeps;
  ctx: EngineCtx;
  state: EngineState;
  db: FakeDb;
  clock: FakeClock;
  rng: Rng;
  fs: FakeFs;
  exec: FakeExec;
  log: FakeLog;
  timers: FakeTimers;
  adapter: FakeAdapter;
  git: FakeGit;
  exit: FakeExit;
  policy: FakePolicy;
  memory: FakeMemory;
  usage: FakeUsage;
  prompts: FakePrompts;
  proc: FakeProc;
  kicks: { count: number };
  nested: NestedCall[];
}

const HOME = '/home/orch';

function defaultConfig(): Config {
  return {
    home: HOME,
    server: { port: 8787, bind: '127.0.0.1' },
    log: { level: 'info' },
    scheduler: {
      tick_interval_ms: 1000,
      sleep_gap_threshold_ms: 15000,
      global_max_parallel: 4,
      session_window_ms: 18000000,
      kill_grace_ms: 10000,
      park_threshold: 0.9,
      pause_run_on_limit: false,
    },
    caps: {
      quality_attempts: 3,
      infra_attempts: 3,
      conflict_rounds: 2,
      format_retries: 1,
      fix_rounds: 2,
      planner_attempts: 3,
      reap_free: 5,
    },
    roles: {
      planner: { timeout_s: 900, max_turns: 40 },
      builder: { timeout_s: 1200, max_turns: 60 },
      qa: { timeout_s: 900, max_turns: 40 },
    },
    budget: { base: 10, per_task: 3, resume_extension: 10 },
    retention: { log_days: 30, idempotency_hours: 24 },
    memory: { note_max_chars: 300, last_n: 20 },
    models: { disallowed: [] },
    merge: { fast_test: null },
    exit_check: {
      default_timeout_s: 300,
      output_tail_lines: 200,
      max_output_bytes: 1048576,
      final_timeout_s: 1800,
      extra_path: [],
    },
    git: { user_name: 'orchestrator', user_email: 'orchestrator@localhost' },
    accounts: { default_max_sessions_per_5h: null, default_max_parallel: 1 },
    limits: { max_active_runs: 5, max_sse_streams: 20 },
  };
}

/** Builds every fake, wires them into an EngineDeps/EngineCtx, and exposes the fakes for assertions. */
export function createTestEnv(opts?: { alivePids?: number[] }): TestEnv {
  const db = createFakeDb();
  const clock = createFakeClock();
  const rng = createFakeRng();
  const fs = createFakeFs();
  const exec = createFakeExec();
  const log = createFakeLog();
  const timers = createFakeTimers();
  const adapter = createFakeAdapter();
  const git = createFakeGit();
  const exit = createFakeExit();
  const policy = createFakePolicy(HOME);
  const memory = createFakeMemory();
  const usage = createFakeUsage();
  const prompts = createFakePrompts();
  const proc = createFakeProc(opts?.alivePids);
  const state = createEngineState(proc);
  const config = defaultConfig();

  // createEngine reads the optional `proc` from deps (EngineDeps & { proc?: ProcessOps }) so tests can inject a fake ProcessOps.
  const deps: EngineDeps & { proc: ProcessOps } = {
    db,
    clock,
    rng,
    fs,
    exec,
    log,
    timers,
    config,
    paths: makeOrchPaths(HOME),
    claudeBin: '/usr/local/bin/claude',
    universalDefault: 'UNIVERSAL DEFAULT',
    adapters: { claude_code: adapter, antigravity: adapter, codex: adapter, fake: adapter },
    git,
    exit,
    policy,
    memory,
    usage,
    prompts,
    proc,
  };

  const kicks = { count: 0 };
  const ctx: EngineCtx = {
    deps,
    state,
    kick(): void {
      kicks.count += 1;
    },
  };

  return {
    deps,
    ctx,
    state,
    db,
    clock,
    rng,
    fs,
    exec,
    log,
    timers,
    adapter,
    git,
    exit,
    policy,
    memory,
    usage,
    prompts,
    proc,
    kicks,
    nested: [],
  };
}
