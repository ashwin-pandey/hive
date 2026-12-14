const COMMAND_RE = /^[A-Za-z0-9_@%+=,./~-]+$/;

export const COMMAND_ERROR = 'Use a single executable name or absolute path, with no spaces or shell syntax.';

/** Empty input means "use the default command" (null). Returns an error text for an invalid command. */
export function parseCommand(text: string): { value: string | null; error: string | null } {
  const t = text.trim();
  if (t === '') return { value: null, error: null };
  if (t.length > 200 || !COMMAND_RE.test(t)) return { value: null, error: COMMAND_ERROR };
  return { value: t, error: null };
}
