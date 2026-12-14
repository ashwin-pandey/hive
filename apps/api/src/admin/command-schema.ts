import { z } from 'zod';

/**
 * A custom Claude Code executable for one account: a name found on PATH (for example `claude-work`)
 * or an absolute path. It is started directly, never through a shell, so no spaces, quotes or
 * shell syntax are accepted and arguments cannot be smuggled in.
 */
export const commandSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_@%+=,./~-]+$/, 'Use a single executable name or absolute path, with no spaces or shell syntax.');
