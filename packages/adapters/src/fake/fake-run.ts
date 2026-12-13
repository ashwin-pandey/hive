import type { AdapterDeps, AgentRun, CancelReason, RunFinish, RunRequest, SessionEvent } from '@orch/core/ports';
import { STDERR_TAIL_BYTES } from '../constants';
import { DeadlineWatch } from '../claude/deadline-watch';
import { finalizeSummary } from '../claude/finalize-summary';
import { ingestEvent } from '../claude/ingest-event';
import { newSummary } from '../claude/new-summary';
import { spawnFailedFinish } from '../spawn-failed-finish';
import { interpretScenario } from './interpret-scenario';
import type { InterpretResult } from './interpret-scenario';
import type { FakeStep } from './parse-scenario';

export interface FakeRunArgs {
  pid: number;
  req: RunRequest;
  deps: AdapterDeps;
  onEvent: (e: SessionEvent) => void;
  loadSteps: () => Promise<FakeStep[]>;
}

export class FakeRun implements AgentRun {
  readonly pid: number;
  readonly finished: Promise<RunFinish>;
  private reason: CancelReason | null = null;
  private isFinished = false;
  private wake: () => void = () => undefined;
  private readonly cancelled: Promise<void>;
  private readonly watch: DeadlineWatch;
  private readonly stderrTexts: string[] = [];

  constructor(private readonly args: FakeRunArgs) {
    this.pid = args.pid;
    this.cancelled = new Promise<void>((resolve) => {
      this.wake = resolve;
    });
    this.watch = new DeadlineWatch(args.deps.clock, args.deps.every, args.req.limits.timeoutMs, () =>
      this.requestCancel('timeout'),
    );
    this.finished = this.execute();
  }

  getDeadlineMono(): number {
    return this.watch.getDeadlineMono();
  }

  setDeadlineMono(v: number): void {
    this.watch.setDeadlineMono(v);
  }

  cancel(reason: CancelReason): Promise<void> {
    if (!this.isFinished) this.requestCancel(reason);
    return this.finished.then(() => undefined);
  }

  private requestCancel(reason: CancelReason): void {
    if (this.reason === null) this.reason = reason;
    this.wake();
  }

  private async execute(): Promise<RunFinish> {
    const { deps, req, onEvent } = this.args;
    const start = deps.clock.mono();
    let steps: FakeStep[];
    try {
      steps = await this.args.loadSteps();
    } catch (error) {
      const err = error as { code?: unknown; message?: unknown };
      const message = typeof err?.message === 'string' ? err.message : String(error);
      this.watch.stop();
      this.isFinished = true;
      this.safeEmit({
        type: 'spawn_error',
        code: typeof err?.code === 'string' ? err.code : null,
        message,
      });
      return spawnFailedFinish(deps.clock.mono() - start, message);
    }

    const acc = newSummary();
    const emit = (e: SessionEvent): void => {
      ingestEvent(acc, e);
      if (e.type === 'result') acc.final_text = e.result_text;
      if (e.type === 'stderr') this.stderrTexts.push(e.text);
      this.safeEmit(e);
    };

    let result: InterpretResult;
    try {
      result = await interpretScenario({
        steps,
        ctx: { SESSION_ID: req.sessionId, TASK_ID: req.taskId ?? '', RUN_ID: req.runId },
        workdir: req.workdir,
        deps,
        getDeadlineMono: () => this.watch.getDeadlineMono(),
        cancelReason: () => this.reason,
        requestCancel: (r) => this.requestCancel(r),
        whenCancelled: () => this.cancelled,
        emit,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      emit({ type: 'stderr', text: 'fake adapter error: ' + message });
      result = { exit_code: 1, signal: null };
    }

    this.watch.stop();
    this.isFinished = true;
    return {
      exit_code: result.exit_code,
      signal: result.signal,
      spawn_failed: false,
      cancel_reason: this.reason,
      duration_ms: deps.clock.mono() - start,
      stderr_tail: this.stderrTexts.join('\n').slice(-STDERR_TAIL_BYTES),
      raw_truncated: false,
      oversize_lines: 0,
      parse_errors: 0,
      summary: finalizeSummary(acc),
    };
  }

  private safeEmit(e: SessionEvent): void {
    try {
      this.args.onEvent(e);
    } catch (error) {
      this.args.deps.log.error('onEvent threw', { error: error instanceof Error ? error.message : String(error) });
    }
  }
}
