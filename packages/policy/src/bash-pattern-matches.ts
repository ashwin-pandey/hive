// Does a Bash(<inner>) permission rule match a command text.
// Rules: a trailing '*' makes the rule a prefix match; a prefix ending in a space also matches the bare command.
export function bashPatternMatches(pattern: string, command: string): boolean {
  const inner = pattern.slice(5, -1); // Bash(<inner>)
  if (!inner.endsWith('*')) return command === inner;
  const prefix = inner.slice(0, -1);
  return command.startsWith(prefix) || (prefix.endsWith(' ') && command === prefix.trimEnd());
}
