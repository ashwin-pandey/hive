// Types only: no runtime code in this file.
import type { CheckResultInput, ClassifyResult, RunFinish, Tx } from '@orch/core/ports';
import type {
  AccountId, Argv, EpochMs, FindingInput, PlanBody, ProfileId, Run, RunId, Session, SessionId, Task, TaskId,
} from '@orch/core/types';
import type { RunState, SessionState, TaskState } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';

export interface EffectParams {
  session_id?: SessionId;
  profile_id?: ProfileId;
  failure_text?: string;
  findings?: FindingInput[];
  verdict_summary?: string;
  checks?: CheckResultInput[];
  denials?: Array<{ tool_name: string; tool_use_id: string }>;
  question?: string;
  limit?: { resets_at: EpochMs; account_id: AccountId };
  merged_sha?: string;
  format_cause?: string;
  plan_valid?: boolean;
  can_dispatch?: boolean;
  notes?: string[];
  fix_failure_text?: string;
  plan_body?: PlanBody;
  pid?: number | null;
  fast_test?: Argv;
  /** Smoke command (`.hive/smoke.json`) of a failed final check; the fix task must make it pass too. */
  smoke_test?: Argv;
  guidance?: string | null;
}

export type SessionParams = EffectParams & {
  exit_code?: number | null;
  classification?: ClassifyResult;
  finish?: RunFinish;
};

export type ApplyResult =
  | { applied: true; from: string; to: string; post: Array<() => Promise<void>> }
  | { applied: false; reason: 'cas' | 'no_transition' | 'missing' };

export interface ApplyOpts<S extends string, P = EffectParams> {
  expected_from: S;
  params?: P;
}

export interface NestedApply {
  task(id: TaskId, event: string, o: ApplyOpts<TaskState>): ApplyResult;
  run(id: RunId, event: string, o: ApplyOpts<RunState>): ApplyResult;
  session(id: SessionId, event: string, o: ApplyOpts<SessionState, SessionParams>): ApplyResult;
  later: {
    task(id: TaskId, event: string, o: ApplyOpts<TaskState>): Promise<ApplyResult>;
    run(id: RunId, event: string, o: ApplyOpts<RunState>): Promise<ApplyResult>;
    session(id: SessionId, event: string, o: ApplyOpts<SessionState, SessionParams>): Promise<ApplyResult>;
  };
}

export interface EffectCtx {
  t: Tx;
  ctx: EngineCtx;
  machine: 'task' | 'run' | 'session';
  event: string;
  suffix: string | null;
  task: Task | null;
  run: Run | null;
  session: Session | null;
  patch: Record<string, unknown>;
  params: SessionParams;
  now: EpochMs;
  post: Array<() => Promise<void>>;
  apply: NestedApply;
}

export type EffectFn = (ec: EffectCtx) => void;
