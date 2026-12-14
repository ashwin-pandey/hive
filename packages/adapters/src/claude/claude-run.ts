import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import type {
  AdapterDeps,
  AgentRun,
  CancelReason,
  ClaudeAdapterConfig,
  RunFinish,
  RunRequest,
  SessionEvent,
} from '@orch/core/ports';
import { spawnFailedFinish } from '../spawn-failed-finish';
import { claudeDialect } from './claude-dialect';
import type { RunDialect } from '../run-dialect';
import { DeadlineWatch } from './deadline-watch';
import { killProcessGroup } from './kill-process-group';
import { RawCapture } from './raw-capture';
import { StderrCollector } from './stderr-collector';
import { StdoutProcessor } from './stdout-processor';

function errCode(err: unknown): string | null {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** One agent CLI process (Claude Code unless another dialect is given): spawn, stream, cancel and finish. */
export class ClaudeRun implements AgentRun {
  readonly pid: number | null = null;
  readonly finished: Promise<RunFinish>;

  private readonly cfg: ClaudeAdapterConfig;
  private readonly deps: AdapterDeps;
  private readonly emit: (e: SessionEvent) => void;
  private readonly start: number;
  private resolveFinished!: (f: RunFinish) => void;
  private deadline: DeadlineWatch | null = null;
  private closed = false;
  private cancelReason: CancelReason | null = null;
  private failedDone = false;

  private readonly dialect: RunDialect;

  constructor(cfg: ClaudeAdapterConfig, deps: AdapterDeps, req: RunRequest, onEvent: (e: SessionEvent) => void, dialect: RunDialect = claudeDialect) {
    this.dialect = dialect;
    this.cfg = cfg;
    this.deps = deps;
    this.start = deps.clock.mono();
    this.emit = (e: SessionEvent): void => {
      try {
        onEvent(e);
      } catch (error) {
        try {
          deps.log.error('onEvent threw', { error: errMessage(error) });
        } catch {
          // ignore
        }
      }
    };
    this.finished = new Promise<RunFinish>((resolve) => {
      this.resolveFinished = resolve;
    });

    let child: ChildProcess;
    try {
      dialect.prepare?.(req, cfg);
      child = spawn(dialect.bin(cfg, req), [...(req.commandArgs ?? []), ...dialect.argv(req, cfg)], {
        cwd: req.workdir,
        env: { ...dialect.env(req, cfg), ...(req.commandEnv ?? {}) },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      });
    } catch (err) {
      this.failSpawn(err);
      return;
    }

    child.on('error', (err: unknown) => {
      if (child.pid === undefined) {
        this.failSpawn(err);
      } else {
        try {
          deps.log.warn('claude child error', { error: errMessage(err) });
        } catch {
          // ignore
        }
      }
    });

    if (child.pid === undefined) return; // the pending 'error' event reports the failure

    const pid = child.pid;
    this.pid = pid;

    const raw = new RawCapture(deps.fs, deps.log, req.rawLogPath);
    const stdout = new StdoutProcessor({ onEvent: this.emit, raw, log: deps.log, normalize: dialect.createNormalizer(req) });
    const stderr = new StderrCollector();

    this.deadline = new DeadlineWatch(deps.clock, deps.every, req.limits.timeoutMs, () => {
      void this.cancel('timeout');
    });

    child.stdout?.on('data', (chunk: Uint8Array) => stdout.push(chunk));
    child.stderr?.on('data', (chunk: Uint8Array) => {
      for (const e of stderr.push(chunk)) this.emit(e);
    });

    let closedOnce = false;
    child.on('close', (code: number | null, signal: NodeJS.Signals | null) => {
      if (closedOnce) return;
      closedOnce = true;
      this.closed = true;
      void (async (): Promise<void> => {
        stdout.end();
        for (const e of stderr.end()) this.emit(e);
        this.deadline?.stop();
        killProcessGroup(pid, 'SIGKILL');
        if (dialect.afterRun !== undefined) {
          try {
            stdout.inject(await dialect.afterRun(req, cfg, deps));
          } catch (error) {
            try {
              deps.log.warn('afterRun failed', { error: errMessage(error) });
            } catch {
              // ignore
            }
          }
        }
        await raw.flush();
        this.resolveFinished({
          exit_code: code,
          signal,
          spawn_failed: false,
          cancel_reason: this.cancelReason,
          duration_ms: deps.clock.mono() - this.start,
          stderr_tail: stderr.tail(),
          raw_truncated: raw.truncated,
          oversize_lines: stdout.oversizeLines,
          parse_errors: stdout.parseErrors,
          summary: stdout.summary,
        });
      })();
    });
  }

  getDeadlineMono(): number {
    return this.deadline?.getDeadlineMono() ?? 0;
  }

  setDeadlineMono(v: number): void {
    this.deadline?.setDeadlineMono(v);
  }

  cancel(reason: CancelReason): Promise<void> {
    const done = this.finished.then(() => undefined);
    try {
      const pid = this.pid;
      if (this.closed || this.cancelReason !== null || pid === null) return done;
      this.cancelReason = reason;
      killProcessGroup(pid, 'SIGTERM');
      void this.deps.sleep(this.cfg.killGraceMs).then(() => {
        if (!this.closed) killProcessGroup(pid, 'SIGKILL');
      });
    } catch (error) {
      try {
        this.deps.log.error('cancel failed', { error: errMessage(error) });
      } catch {
        // ignore
      }
    }
    return done;
  }

  private failSpawn(err: unknown): void {
    if (this.failedDone) return;
    this.failedDone = true;
    const message = errMessage(err);
    this.emit({ type: 'spawn_error', code: errCode(err), message });
    this.resolveFinished(spawnFailedFinish(this.deps.clock.mono() - this.start, message));
  }
}
