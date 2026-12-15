import type { Clock, Config, Db, EngineDeps, Exec, Fs, Logger, OrchPaths, Rng } from '@orch/core/ports';
import type { GitFaultPoint } from '@orch/core/ports';
import { createGitOps } from '@orch/git/exec/create-git-ops';
import { createExitOps } from '@orch/exit/create-exit-ops';
import { createPolicyOps } from '@orch/policy/generate-policy';
import type { PermissionSettings } from '@orch/policy/strict-preset';
import { createMemoryOps } from '@orch/memory/create-memory-ops';
import { createUsageOps } from '@orch/usage/create-usage-ops';
import { createPromptOps } from '@orch/core/prompts/create-prompt-ops';
import { createAntigravityAdapter } from '@orch/adapters/antigravity/create-antigravity-adapter';
import { createClaudeAdapter } from '@orch/adapters/claude/create-claude-adapter';
import { createCodexAdapter } from '@orch/adapters/codex/create-codex-adapter';
import { createFakeAdapter } from '@orch/adapters/fake/create-fake-adapter';
import type { NodeTimers } from './create-node-timers';
import type { PromptAssets } from './load-prompt-data';

export interface ComposeArgs {
  db: Db;
  clock: Clock;
  rng: Rng;
  fs: Fs;
  exec: Exec;
  log: Logger;
  timers: NodeTimers;
  sleep(ms: number): Promise<void>;
  config: Config;
  paths: OrchPaths;
  claudeBin: string;
  /** Default executables of the other providers (a bare name is looked up on PATH). */
  antigravityBin?: string;
  codexBin?: string;
  scenariosDir: string;
  scratchDir: string;
  processEnv: Record<string, string | undefined>;
  execDir: string;
  prompts: PromptAssets;
  remoteUrl?(repo: string): string;
  /** The Standard preset's switches and custom allow rules, read for each new session. */
  permissions?: () => PermissionSettings;
  fault?(point: GitFaultPoint): void;
}

export function composeEngineDeps(a: ComposeArgs): EngineDeps {
  const { db, clock, rng, fs, exec, log, timers, sleep, config, paths, claudeBin, processEnv, execDir } = a;

  const git = createGitOps({
    exec,
    fs,
    clock,
    home: config.home,
    processEnv,
    extraPath: config.exit_check.extra_path,
    execDir,
    getRunInfo: async (runId) => {
      const run = db.read.getRun(runId);
      if (run === null) throw new Error(`unknown run ${runId}`);
      return { repo: run.repo, base_branch: run.base_branch };
    },
    getSettings: async () => {
      const s = db.read.getSettings();
      return { git_user_name: s.git_user_name, git_user_email: s.git_user_email };
    },
    sleep,
    ...(a.remoteUrl !== undefined ? { remoteUrl: a.remoteUrl } : {}),
    ...(a.fault !== undefined ? { fault: a.fault } : {}),
  });

  const exit = createExitOps({
    exec,
    worktreePath: (taskId) => paths.taskWorktree(taskId),
    processEnv,
    execDir,
    extraPath: config.exit_check.extra_path,
    defaultTimeoutS: config.exit_check.default_timeout_s,
    maxOutputBytes: config.exit_check.max_output_bytes,
  });

  const policy = createPolicyOps({ home: config.home, ...(a.permissions !== undefined ? { permissions: a.permissions } : {}) });
  const usage = createUsageOps();
  const memory = createMemoryOps({
    fs,
    clock,
    memoryFile: (runId) => paths.memoryFile(runId),
    getLastN: async () => config.memory.last_n,
  });
  const promptOps = createPromptOps(a.prompts.data);

  const ad = {
    clock,
    fs,
    log,
    sleep,
    every: (ms: number, fn: () => void) => {
      const h = timers.setInterval(fn, ms);
      return {
        stop: () => {
          h.clear();
        },
      };
    },
  };

  const adapterCfg = {
    claudeBin,
    path: processEnv.PATH ?? '',
    home: processEnv.HOME ?? '',
    ...((processEnv.USER ?? processEnv.LOGNAME) !== undefined ? { user: (processEnv.USER ?? processEnv.LOGNAME) as string } : {}),
    scratchDir: a.scratchDir,
    killGraceMs: config.scheduler.kill_grace_ms,
    ...(a.antigravityBin !== undefined ? { antigravityBin: a.antigravityBin } : {}),
    ...(a.codexBin !== undefined ? { codexBin: a.codexBin } : {}),
  };
  const adapters = {
    claude_code: createClaudeAdapter(adapterCfg, ad),
    antigravity: createAntigravityAdapter(adapterCfg, ad),
    codex: createCodexAdapter(adapterCfg, ad),
    fake: createFakeAdapter({ scenariosDir: a.scenariosDir }, ad),
  };

  return {
    db,
    clock,
    rng,
    fs,
    exec,
    log,
    timers,
    config,
    paths,
    claudeBin,
    universalDefault: a.prompts.universalDefault,
    adapters,
    git,
    exit,
    policy,
    memory,
    usage,
    prompts: promptOps,
  };
}
