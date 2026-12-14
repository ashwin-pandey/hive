import { execFile } from 'node:child_process';
import type { ClaudeAdapterConfig, ProbeRequest, ProbeResult } from '@orch/core/ports';
import { VERSION_TIMEOUT_MS } from '../constants';
import { buildEnv } from './build-env';
import { DEFAULT_CODEX_BIN } from './dialect';

type Done = { out: string; err: string; error: (NodeJS.ErrnoException & { killed?: boolean }) | null };

function exec(bin: string, args: string[], env: Record<string, string>, cwd: string, cmd: { args?: string[]; env?: Record<string, string> } = {}): Promise<Done> {
  return new Promise((resolve) => {
    try {
      execFile(bin, [...(cmd.args ?? []), ...args], { env: { ...env, ...(cmd.env ?? {}) }, cwd, timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
        resolve({ out: String(stdout ?? ''), err: String(stderr ?? ''), error: error as Done['error'] });
      });
    } catch (e) {
      resolve({ out: '', err: '', error: e as Done['error'] });
    }
  });
}

/**
 * Account health check without spending model tokens: `codex --version` (installed?) then
 * `codex login status` (signed in? exits non-zero when not). Codex shows no quota windows here. Never throws.
 */
export async function probeCodex(cfg: ClaudeAdapterConfig, req: ProbeRequest): Promise<ProbeResult> {
  try {
    const bin = req.command ?? cfg.codexBin ?? DEFAULT_CODEX_BIN;
    const env = buildEnv({ env: {}, accountConfigDir: req.accountConfigDir, gitIdentity: null } as never, cfg);
    const cmd = { args: req.commandArgs ?? [], env: req.commandEnv ?? {} };
    const v = await exec(bin, ['--version'], env, cfg.scratchDir, cmd);
    if (v.error !== null) {
      const e = v.error;
      if (e.code === 'ENOENT' || e.code === 'EACCES') return { ok: false, code: 'not_installed', message: String(e.message).slice(0, 200) };
      if (e.killed === true) return { ok: false, code: 'timeout', message: 'codex --version timed out' };
      return { ok: false, code: 'error', message: (v.err.trim() || String(e.message)).slice(0, 200) };
    }
    const m = /\d+\.\d+\.\d+/.exec(v.out);
    if (m === null) return { ok: false, code: 'error', message: ('no version in output: ' + v.out.trim()).slice(0, 200) };
    const login = await exec(bin, ['login', 'status'], env, cfg.scratchDir, cmd);
    if (login.error !== null) {
      if (login.error.killed === true) return { ok: false, code: 'timeout', message: 'codex login status timed out' };
      return { ok: false, code: 'not_logged_in', message: ((login.out + login.err).trim() || 'not logged in').slice(0, 200) };
    }
    return { ok: true, version: m[0], model: req.model ?? '', rate: null };
  } catch (err) {
    return { ok: false, code: 'error', message: String((err as Error)?.message ?? err).slice(0, 200) };
  }
}
