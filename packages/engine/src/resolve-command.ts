import type { Exec } from '@orch/core/ports';
import { aliasDefinitionFrom, parseAliasDefinition } from './parse-alias';
import type { ExpandedCommand } from './parse-alias';

export type ResolvedCommand = ExpandedCommand & { via: 'executable' | 'alias' };
export type ResolveResult = { ok: true; value: ResolvedCommand } | { ok: false; error: string };

/** One look-up starts an interactive shell, which can be slow while the machine is busy (several sessions starting, tests running). */
const SHELL_TIMEOUT_MS = 20000;
const SHELL_ATTEMPTS = 3;
const SHELL_BACKOFF_MS = 400;

export interface ResolveOptions {
  /** Time allowed for one shell look-up, in ms. */
  shellTimeoutMs?: number;
  /** How many times the look-up is tried before giving up. */
  attempts?: number;
  /** Pause before the second try; doubled before each further one. 0 in tests. */
  backoffMs?: number;
}

const pause = (ms: number): Promise<void> => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

async function onPath(exec: Exec, name: string, env: Record<string, string>): Promise<boolean> {
  try {
    const r = await exec.run(['/bin/sh', '-c', 'command -v -- "$1"', 'sh', name], { env, timeoutMs: 5000 });
    return r.exitCode === 0 && r.stdout.trim() !== '';
  } catch {
    return false;
  }
}

function cleanEnv(processEnv: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(processEnv)) if (v !== undefined) out[k] = v;
  return out;
}

/**
 * Turns the command the person typed into something Hive can start directly, with no shell:
 * an executable on PATH or an absolute path is used as it is; otherwise the name is looked up once as an alias in the
 * person's own shell (`$SHELL -ic 'alias name'`) and expanded into a program, arguments and environment variables.
 */
export async function resolveCommand(exec: Exec, processEnv: Record<string, string | undefined>, name: string, options: ResolveOptions = {}): Promise<ResolveResult> {
  const env = cleanEnv(processEnv);
  if (await onPath(exec, name, env)) return { ok: true, value: { bin: name, args: [], env: {}, via: 'executable' } };
  if (name.includes('/')) return { ok: false, error: `${name} is not an executable file.` };

  const shell = env.SHELL !== undefined && env.SHELL.startsWith('/') ? env.SHELL : '/bin/zsh';
  const timeoutMs = options.shellTimeoutMs ?? SHELL_TIMEOUT_MS;
  const attempts = Math.max(1, options.attempts ?? SHELL_ATTEMPTS);
  let backoff = options.backoffMs ?? SHELL_BACKOFF_MS;
  let out = '';
  let timedOutEveryTime = true;
  // The look-up is retried: a slow or briefly failing shell start is not the same as an alias that does not exist.
  for (let attempt = 1; attempt <= attempts; attempt++) {
    out = '';
    try {
      const r = await exec.run([shell, '-ic', 'alias -- "$1"', 'hive', name], { env, timeoutMs });
      out = r.stdout;
      if (!r.timedOut) timedOutEveryTime = false;
    } catch {
      timedOutEveryTime = false;
    }
    if (aliasDefinitionFrom(out, name) !== null) break;
    if (attempt < attempts) {
      await pause(backoff);
      backoff *= 2;
    }
  }
  const definition = aliasDefinitionFrom(out, name);
  if (definition === null) {
    if (timedOutEveryTime) {
      return { ok: false, error: `Looking up ${name} in your shell (${shell}) timed out ${attempts} times, ${Math.round(timeoutMs / 1000)} seconds each. The shell was probably busy or its start-up file is slow: try again, or give the full path of the program instead.` };
    }
    return { ok: false, error: `${name} is not an executable on PATH and not an alias in your shell (${shell}). Use an executable name, an absolute path, or a plain alias.` };
  }
  const parsed = parseAliasDefinition(definition, env.HOME ?? '');
  if (!parsed.ok) return { ok: false, error: `The alias ${name} cannot be used: ${parsed.error}. Hive runs a program directly, so use a plain alias such as VAR=value program.` };
  if (!(await onPath(exec, parsed.value.bin, env))) {
    return { ok: false, error: `The alias ${name} runs ${parsed.value.bin}, which is not an executable on PATH.` };
  }
  return { ok: true, value: { ...parsed.value, via: 'alias' } };
}
