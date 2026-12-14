import { z } from 'zod';
import { ApiError } from '../errors/api-error';

/**
 * A custom command for one account: an executable name on PATH, an absolute path, or the name of a plain shell alias
 * (for example `claude-work`). The text typed here is only a name: no spaces, quotes or shell syntax are accepted.
 * An alias is expanded once, by the engine, into a program plus variables and started directly, never through a shell.
 */
export const commandSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_@%+=,./~-]+$/, 'Use a single executable name or absolute path, with no spaces or shell syntax.');

/** Rejects a command that is neither an executable nor an expandable alias, so the failure shows when saving, not in a run. */
export async function checkCommand(
  deps: { resolveCommand?: (name: string) => Promise<{ ok: true } | { ok: false; error: string }> },
  provider: string,
  command: string | null | undefined,
): Promise<void> {
  if (command === undefined || command === null || provider === 'fake' || deps.resolveCommand === undefined) return;
  const r = await deps.resolveCommand(command);
  if (!r.ok) throw new ApiError('validation_failed', 'The request is invalid.', { fields: [{ field: 'command', message: r.error }] });
}
