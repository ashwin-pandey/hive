import { spawn } from 'node:child_process';
import type { Exec, ExecOptions, ExecResult } from '@orch/core/ports';

const DEFAULT_MAX_OUTPUT_BYTES = 1048576;
const KILL_GRACE_MS = 10000;

function killGroup(pid: number | undefined, signal: NodeJS.Signals): void {
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch {
    // the group may already be gone
  }
}

export function createNodeExec(): Exec {
  return {
    run(argv: Readonly<string[]>, opts: ExecOptions = {}): Promise<ExecResult> {
      return new Promise<ExecResult>((resolve, reject) => {
        const start = Date.now();
        const max = opts.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
        const hasStdin = typeof opts.stdin === 'string';
        const child = spawn(argv[0] as string, argv.slice(1), {
          cwd: opts.cwd,
          env: opts.env ?? {},
          detached: true,
          stdio: [hasStdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
        });

        let timedOut = false;
        let truncated = false;
        let termTimer: NodeJS.Timeout | undefined;
        let killTimer: NodeJS.Timeout | undefined;
        const clearTimers = (): void => {
          if (termTimer) clearTimeout(termTimer);
          if (killTimer) clearTimeout(killTimer);
        };

        const makeCollector = (): { chunks: Buffer[]; push: (b: Buffer) => void } => {
          const chunks: Buffer[] = [];
          let size = 0;
          return {
            chunks,
            push(b: Buffer): void {
              const room = max - size;
              if (room <= 0) {
                if (b.length > 0) truncated = true;
                return;
              }
              if (b.length > room) {
                chunks.push(b.subarray(0, room));
                size += room;
                truncated = true;
              } else {
                chunks.push(b);
                size += b.length;
              }
            },
          };
        };
        const out = makeCollector();
        const err = makeCollector();
        child.stdout?.on('data', (b: Buffer) => out.push(b));
        child.stderr?.on('data', (b: Buffer) => err.push(b));
        child.stdout?.on('error', () => undefined);
        child.stderr?.on('error', () => undefined);

        if (hasStdin && child.stdin) {
          child.stdin.on('error', () => undefined);
          child.stdin.end(opts.stdin);
        }

        if (opts.timeoutMs !== undefined) {
          termTimer = setTimeout(() => {
            timedOut = true;
            killGroup(child.pid, 'SIGTERM');
            killTimer = setTimeout(() => killGroup(child.pid, 'SIGKILL'), KILL_GRACE_MS);
          }, opts.timeoutMs);
        }

        child.on('error', (e) => {
          clearTimers();
          reject(e);
        });

        child.on('close', (code, signal) => {
          clearTimers();
          killGroup(child.pid, 'SIGKILL');
          resolve({
            exitCode: signal ? null : code,
            signal: signal ?? null,
            stdout: Buffer.concat(out.chunks).toString('utf8'),
            stderr: Buffer.concat(err.chunks).toString('utf8'),
            timedOut,
            truncated,
            durationMs: Math.max(0, Date.now() - start),
          });
        });
      });
    },
  };
}
