import { execFile } from 'node:child_process';
import type { ClaudeAdapterConfig, RunRequest } from '@orch/core/ports';
import { VERSION_TIMEOUT_MS } from '../constants';
import { buildEnv } from './build-env';

export type VersionResult =
  | { ok: true; version: string }
  | { ok: false; code: 'not_installed' | 'timeout' | 'error'; message: string };

export function runVersionCommand(
  cfg: ClaudeAdapterConfig,
  accountConfigDir: string,
  timeoutMs: number = VERSION_TIMEOUT_MS,
  command: { bin?: string | null; args?: string[]; env?: Record<string, string> } = {},
): Promise<VersionResult> {
  return new Promise<VersionResult>((resolve) => {
    try {
      const env = buildEnv({ env: {}, accountConfigDir, gitIdentity: null } as unknown as RunRequest, cfg);
      execFile(
        command.bin ?? cfg.claudeBin,
        [...(command.args ?? []), '--version'],
        { env: { ...env, ...(command.env ?? {}) }, cwd: cfg.scratchDir, timeout: timeoutMs, killSignal: 'SIGKILL' },
        (error, stdout, stderr) => {
          try {
            const out = String(stdout ?? '');
            const err = String(stderr ?? '');
            if (error) {
              const e = error as NodeJS.ErrnoException & { killed?: boolean };
              if (e.code === 'ENOENT' || e.code === 'EACCES') {
                resolve({ ok: false, code: 'not_installed', message: e.message.slice(0, 200) });
              } else if (e.killed === true) {
                resolve({
                  ok: false,
                  code: 'timeout',
                  message: 'claude --version timed out after ' + timeoutMs + ' ms',
                });
              } else {
                resolve({ ok: false, code: 'error', message: (err.trim() || e.message).slice(0, 200) });
              }
              return;
            }
            const match = /\d+\.\d+\.\d+/.exec(out);
            if (match) {
              resolve({ ok: true, version: match[0] });
            } else {
              resolve({
                ok: false,
                code: 'error',
                message: ('no version in output: ' + out.trim()).slice(0, 200),
              });
            }
          } catch (inner) {
            resolve({ ok: false, code: 'error', message: String((inner as Error)?.message ?? inner).slice(0, 200) });
          }
        },
      );
    } catch (e) {
      resolve({ ok: false, code: 'error', message: String((e as Error)?.message ?? e).slice(0, 200) });
    }
  });
}
