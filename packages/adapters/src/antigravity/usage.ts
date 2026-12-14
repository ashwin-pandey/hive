import { execFile } from 'node:child_process';
import type { RateLimitEvent, RateWindow } from '@orch/core/ports';
import type { RateStatus } from '@orch/core/enums';

const WARN_REMAINING = 0.15;

function statusFor(remaining: number): RateStatus {
  if (remaining <= 0) return 'rejected';
  if (remaining <= WARN_REMAINING) return 'allowed_warning';
  return 'allowed';
}

/** Model ids starting with "gemini" draw on the Gemini quota; everything else on the shared Claude and GPT quota. */
export function quotaGroup(model: string): string {
  return /^gemini/i.test(model) ? 'Gemini Models' : 'Claude and GPT models';
}

/**
 * Parses `agy usage` (tab separated: group, label, "NN%", reset time) into the rate-limit event
 * for the quota group of `model`. Returns null when that group is not listed.
 */
export function parseAgyUsage(text: string, model: string): RateLimitEvent | null {
  const group = quotaGroup(model);
  let five: RateWindow | null = null;
  let week: RateWindow | null = null;
  for (const line of text.split('\n')) {
    const cols = line.split('\t').map((c) => c.trim());
    if (cols.length < 4 || cols[0] !== group) continue;
    const m = /^(\d+(?:\.\d+)?)%$/.exec(cols[2] ?? '');
    if (m === null) continue;
    const remaining = Math.min(1, Math.max(0, Number(m[1]) / 100));
    const resets = Date.parse(cols[3] ?? '');
    const window: RateWindow = { utilization: 1 - remaining, resets_at: Number.isFinite(resets) ? resets : null, status: statusFor(remaining) };
    if (/five hour/i.test(cols[1] ?? '')) five = window;
    else if (/weekly/i.test(cols[1] ?? '')) week = window;
  }
  if (five === null && week === null) return null;
  const rank = (s: RateStatus | null): number => (s === 'rejected' ? 2 : s === 'allowed_warning' ? 1 : 0);
  const worst = [five, week].filter((w): w is RateWindow => w !== null).reduce((a, b) => (rank(b.status) > rank(a.status) ? b : a));
  return {
    type: 'rate_limit',
    status: worst.status ?? 'allowed',
    rate_limit_type: worst === week ? 'seven_day' : 'five_hour',
    resets_at: worst.status === 'rejected' ? worst.resets_at : null,
    five_hour: five,
    seven_day: week,
  };
}

export type UsageResult = { ok: true; text: string } | { ok: false; code: 'not_installed' | 'not_logged_in' | 'timeout' | 'error'; message: string };

/** Runs `agy usage` with the account's environment. Never throws. */
export function runAgyUsage(bin: string, env: Record<string, string>, cwd: string, timeoutMs = 15000, cmd: { args?: string[]; env?: Record<string, string> } = {}): Promise<UsageResult> {
  return new Promise((resolve) => {
    try {
      execFile(bin, [...(cmd.args ?? []), 'usage'], { env: { ...env, ...(cmd.env ?? {}) }, cwd, timeout: timeoutMs, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
        const out = String(stdout ?? '');
        const err = String(stderr ?? '');
        if (/sign in|not signed in|log ?in/i.test(out + err)) {
          resolve({ ok: false, code: 'not_logged_in', message: (out || err).trim().slice(0, 200) });
          return;
        }
        if (error) {
          const e = error as NodeJS.ErrnoException & { killed?: boolean };
          if (e.code === 'ENOENT' || e.code === 'EACCES') resolve({ ok: false, code: 'not_installed', message: e.message.slice(0, 200) });
          else if (e.killed === true) resolve({ ok: false, code: 'timeout', message: 'agy usage timed out' });
          else resolve({ ok: false, code: 'error', message: (err.trim() || e.message).slice(0, 200) });
          return;
        }
        resolve({ ok: true, text: out });
      });
    } catch (e) {
      resolve({ ok: false, code: 'error', message: String((e as Error)?.message ?? e).slice(0, 200) });
    }
  });
}
