import type { Fs } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';

/** Where a repository declares its end-to-end smoke test, relative to the repository root. */
export const SMOKE_FILE = '.hive/smoke.json';

export type SmokeConfig = { ok: true; argv: Argv; timeout_s: number | null } | { ok: false; error: string };

/**
 * Reads `.hive/smoke.json` from a checked-out tree: `{"argv": ["node", "--test", "tests/e2e.test.ts"], "timeout_s": 300}`.
 * Returns null when the file does not exist. A file that exists but is unusable is an error, so the fix task repairs it.
 * `argv` is an array of non-empty strings run without a shell; `timeout_s` is optional.
 */
export async function readSmokeConfig(fs: Fs, root: string): Promise<SmokeConfig | null> {
  const path = `${root}/${SMOKE_FILE}`;
  if (!(await fs.exists(path))) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(await fs.readFile(path));
  } catch {
    return { ok: false, error: `${SMOKE_FILE} is not valid JSON.` };
  }
  const o = raw as { argv?: unknown; timeout_s?: unknown } | null;
  if (typeof o !== 'object' || o === null || Array.isArray(o)) {
    return { ok: false, error: `${SMOKE_FILE} must be a JSON object with an "argv" array.` };
  }
  const argv = o.argv;
  if (!Array.isArray(argv) || argv.length === 0 || argv.some((a) => typeof a !== 'string' || a === '')) {
    return { ok: false, error: `${SMOKE_FILE}: "argv" must be a non-empty array of non-empty strings (no shell string).` };
  }
  const t = o.timeout_s;
  if (t !== undefined && (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t > 3600)) {
    return { ok: false, error: `${SMOKE_FILE}: "timeout_s" must be a whole number from 1 to 3600.` };
  }
  return { ok: true, argv: argv as string[], timeout_s: typeof t === 'number' ? t : null };
}
