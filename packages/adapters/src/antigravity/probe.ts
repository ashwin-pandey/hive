import { execFile } from 'node:child_process';
import type { ClaudeAdapterConfig, ProbeRequest, ProbeResult } from '@orch/core/ports';
import { VERSION_TIMEOUT_MS } from '../constants';
import { buildEnv } from './build-env';
import { DEFAULT_ANTIGRAVITY_BIN } from './dialect';
import { parseAgyUsage, runAgyUsage } from './usage';

function versionOf(bin: string, env: Record<string, string>, cwd: string, cmd: { args?: string[]; env?: Record<string, string> } = {}): Promise<{ ok: true; version: string } | Extract<ProbeResult, { ok: false }>> {
  return new Promise((resolve) => {
    try {
      execFile(bin, [...(cmd.args ?? []), '--version'], { env: { ...env, ...(cmd.env ?? {}) }, cwd, timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
        if (error) {
          const e = error as NodeJS.ErrnoException & { killed?: boolean };
          if (e.code === 'ENOENT' || e.code === 'EACCES') resolve({ ok: false, code: 'not_installed', message: e.message.slice(0, 200) });
          else if (e.killed === true) resolve({ ok: false, code: 'timeout', message: 'agy --version timed out' });
          else resolve({ ok: false, code: 'error', message: (String(stderr).trim() || e.message).slice(0, 200) });
          return;
        }
        const m = /\d+\.\d+\.\d+/.exec(String(stdout));
        resolve(m ? { ok: true, version: m[0] } : { ok: false, code: 'error', message: ('no version in output: ' + String(stdout).trim()).slice(0, 200) });
      });
    } catch (e) {
      resolve({ ok: false, code: 'error', message: String((e as Error)?.message ?? e).slice(0, 200) });
    }
  });
}

/**
 * Account health check without spending model tokens: `agy --version` (installed?) then
 * `agy usage` (signed in? it also returns the quota windows). Never throws.
 */
export async function probeAntigravity(cfg: ClaudeAdapterConfig, command: string | null, req: ProbeRequest): Promise<ProbeResult> {
  try {
    const bin = command ?? req.command ?? cfg.antigravityBin ?? DEFAULT_ANTIGRAVITY_BIN;
    const env = buildEnv({ env: {}, accountConfigDir: req.accountConfigDir, gitIdentity: null } as never, cfg);
    const cmd = { args: req.commandArgs ?? [], env: req.commandEnv ?? {} };
    const version = await versionOf(bin, env, cfg.scratchDir, cmd);
    if (!version.ok) return version;
    const usage = await runAgyUsage(bin, env, cfg.scratchDir, 15000, cmd);
    if (!usage.ok) return usage.code === 'not_logged_in' ? usage : { ok: false, code: usage.code, message: usage.message };
    const model = req.model ?? 'gemini';
    return { ok: true, version: version.version, model, rate: parseAgyUsage(usage.text, model) };
  } catch (err) {
    return { ok: false, code: 'error', message: String((err as Error)?.message ?? err).slice(0, 200) };
  }
}
