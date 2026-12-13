import { spawn } from 'node:child_process';
import type { Exec, ExecOptions, ExecResult } from '@orch/core/ports';

/** Real process runner implementing the `Exec` port: own process group, group kill on timeout. Test helper only. */
export function makeRealExec(): Exec {
  return {
    run(argv: Readonly<string[]>, opts: ExecOptions = {}): Promise<ExecResult> {
      return new Promise((resolve, reject) => {
        const started = Date.now();
        const max = opts.maxOutputBytes ?? 1048576;
        const child = spawn(argv[0] as string, argv.slice(1), {
          cwd: opts.cwd,
          env: opts.env ?? {},
          detached: true,
          stdio: [opts.stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        let truncated = false;
        let timedOut = false;
        let killTimer: NodeJS.Timeout | undefined;
        const add = (cur: string, chunk: Buffer): string => {
          if (cur.length + chunk.length > max) {
            truncated = true;
            return cur + chunk.toString('utf8').slice(0, Math.max(0, max - cur.length));
          }
          return cur + chunk.toString('utf8');
        };
        child.stdout?.on('data', (c: Buffer) => { stdout = add(stdout, c); });
        child.stderr?.on('data', (c: Buffer) => { stderr = add(stderr, c); });
        if (opts.stdin !== undefined) child.stdin?.end(opts.stdin);
        const killGroup = (sig: NodeJS.Signals): void => {
          try { process.kill(-(child.pid as number), sig); } catch { /* group already gone */ }
        };
        const timer = opts.timeoutMs === undefined ? undefined : setTimeout(() => {
          timedOut = true;
          killGroup('SIGTERM');
          killTimer = setTimeout(() => killGroup('SIGKILL'), 10000);
        }, opts.timeoutMs);
        child.on('error', (e) => {
          if (timer) clearTimeout(timer);
          if (killTimer) clearTimeout(killTimer);
          reject(e);
        });
        child.on('close', (code, signal) => {
          if (timer) clearTimeout(timer);
          if (killTimer) clearTimeout(killTimer);
          killGroup('SIGKILL');
          resolve({ exitCode: code, signal: signal, stdout, stderr, timedOut, truncated, durationMs: Date.now() - started });
        });
      });
    },
  };
}
