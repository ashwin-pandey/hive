import { execFile } from 'node:child_process';
import type { ClaudeAdapterConfig, ListModelsResult, ModelInfo, ProbeRequest } from '@orch/core/ports';
import { buildEnv } from './build-env';
import { DEFAULT_ANTIGRAVITY_BIN } from './dialect';

/** Parses `agy models`: one `id<TAB>Label` per line, after a "Fetching available models..." line. */
export function parseAgyModels(text: string): ModelInfo[] {
  const out: ModelInfo[] = [];
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    const [id, ...rest] = line.replace(/\r$/, '').split('\t');
    if (id === undefined || rest.length === 0 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: rest.join(' ').trim() || id });
  }
  return out;
}

/** Runs `agy models` with the account's environment. A listing only: no model call, no quota. Never throws. */
export function listAntigravityModels(cfg: ClaudeAdapterConfig, req: ProbeRequest, timeoutMs = 15000): Promise<ListModelsResult> {
  return new Promise((resolve) => {
    try {
      const bin = req.command ?? cfg.antigravityBin ?? DEFAULT_ANTIGRAVITY_BIN;
      const env = { ...buildEnv({ env: {}, accountConfigDir: req.accountConfigDir, gitIdentity: null } as never, cfg), ...(req.commandEnv ?? {}) };
      execFile(bin, [...(req.commandArgs ?? []), 'models'], { env, timeout: timeoutMs, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
        const out = String(stdout ?? '');
        const err = String(stderr ?? '');
        if (/sign in|not signed in|log ?in/i.test(out + err)) {
          resolve({ ok: false, code: 'not_logged_in', message: (out || err).trim().slice(0, 200) });
          return;
        }
        if (error) {
          const e = error as NodeJS.ErrnoException & { killed?: boolean };
          if (e.code === 'ENOENT' || e.code === 'EACCES') resolve({ ok: false, code: 'not_installed', message: e.message.slice(0, 200) });
          else if (e.killed === true) resolve({ ok: false, code: 'timeout', message: 'agy models timed out' });
          else resolve({ ok: false, code: 'error', message: (err.trim() || e.message).slice(0, 200) });
          return;
        }
        const models = parseAgyModels(out);
        resolve(models.length > 0 ? { ok: true, source: 'cli', models } : { ok: false, code: 'error', message: 'agy models listed nothing' });
      });
    } catch (e) {
      resolve({ ok: false, code: 'error', message: String((e as Error)?.message ?? e).slice(0, 200) });
    }
  });
}
