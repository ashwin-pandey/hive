// Note: bare '@orch/core' has no exports entry (core/package.json maps only './*' and './*.json'),
// so the engine imports the core modules by subpath, which resolve through the './*' pattern.
import type { AgentAdapter, AgentRun, EngineDeps, PromptKind, SessionLogLine } from '@orch/core/ports';
import type { Account, EpochMs, Profile, Run, RunId, Session, SessionId, Task, TaskId } from '@orch/core/types';
import type { Role } from '@orch/core/enums';

export interface ProcessOps {
  /** Same contract as process.kill: throws (code 'ESRCH') when the pid does not exist. signal 0 only probes. pid may be negative (process group). */
  kill(pid: number, signal: 0 | 'SIGTERM' | 'SIGKILL'): void;
  sleep(ms: number): Promise<void>;
}

export interface LiveSession {
  id: SessionId;
  run: AgentRun;
  adapter: AgentAdapter;
  taskId: TaskId | null;
  runId: RunId;
  role: Role;
  buffer: SessionLogLine[];
  flushTimer: { clear(): void } | null;
  startedMono: number;
}

export interface SessionHandle {
  session: Session;
  task: Task | null;
  run: Run;
  profile: Profile;
  account: Account;
  kind: PromptKind | null;
  was_merge_conflict: boolean;
}

export interface EngineState {
  live: Map<SessionId, LiveSession>;
  jobs: Map<string, Promise<void>>;
  cancelling: Set<RunId>;
  shuttingDown: boolean;
  lastTickMs: EpochMs | null;
  commitRetries: Map<TaskId, number>;
  prRetries: Map<RunId, { n: number; next_mono: number }>;
  mergeHold: Map<RunId, number>;
  ending: Set<TaskId>;
  processing: Map<SessionId, Promise<void>>;
  tickRunning: boolean;
  tickScheduled: boolean;
  proc: ProcessOps;
}

export interface EngineCtx {
  deps: EngineDeps;
  state: EngineState;
  kick(): void;
}

const defaultProc: ProcessOps = {
  kill: (pid, signal) => {
    process.kill(pid, signal);
  },
  sleep: (ms) => new Promise<void>((r) => setTimeout(r, ms)),
};

export function createEngineState(proc?: ProcessOps): EngineState {
  return {
    live: new Map(),
    jobs: new Map(),
    cancelling: new Set(),
    shuttingDown: false,
    lastTickMs: null,
    commitRetries: new Map(),
    prRetries: new Map(),
    mergeHold: new Map(),
    ending: new Set(),
    processing: new Map(),
    tickRunning: false,
    tickScheduled: false,
    proc: proc ?? defaultProc,
  };
}
