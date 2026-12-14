import type { Exec } from '@orch/core/ports';
import { aliasDefinitionFrom, parseAliasDefinition } from './parse-alias';
import type { ExpandedCommand } from './parse-alias';

export type ResolvedCommand = ExpandedCommand & { via: 'executable' | 'alias' };
export type ResolveResult = { ok: true; value: ResolvedCommand } | { ok: false; error: string };

const SHELL_TIMEOUT_MS = 10000;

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
export async function resolveCommand(exec: Exec, processEnv: Record<string, string | undefined>, name: string): Promise<ResolveResult> {
  const env = cleanEnv(processEnv);
  if (await onPath(exec, name, env)) return { ok: true, value: { bin: name, args: [], env: {}, via: 'executable' } };
  if (name.includes('/')) return { ok: false, error: `${name} is not an executable file.` };

  const shell = env.SHELL !== undefined && env.SHELL.startsWith('/') ? env.SHELL : '/bin/zsh';
  let out = '';
  try {
    const r = await exec.run([shell, '-ic', 'alias -- "$1"', 'hive', name], { env, timeoutMs: SHELL_TIMEOUT_MS });
    out = r.stdout;
  } catch {
    // fall through: not found
  }
  const definition = aliasDefinitionFrom(out, name);
  if (definition === null) {
    return { ok: false, error: `${name} is not an executable on PATH and not an alias in your shell (${shell}). Use an executable name, an absolute path, or a plain alias.` };
  }
  const parsed = parseAliasDefinition(definition, env.HOME ?? '');
  if (!parsed.ok) return { ok: false, error: `The alias ${name} cannot be used: ${parsed.error}. Hive runs a program directly, so use a plain alias such as VAR=value program.` };
  if (!(await onPath(exec, parsed.value.bin, env))) {
    return { ok: false, error: `The alias ${name} runs ${parsed.value.bin}, which is not an executable on PATH.` };
  }
  return { ok: true, value: { ...parsed.value, via: 'alias' } };
}
