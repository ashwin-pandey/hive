/**
 * Lists the distinct `{{name}}` placeholders of a template text,
 * in order of first appearance. Names match `[a-z][a-z0-9_]*`.
 */
export function placeholdersOf(text: string): string[] {
  const pattern = /\{\{([a-z][a-z0-9_]*)\}\}/g;
  const seen = new Set<string>();
  const names: string[] = [];
  for (const match of text.matchAll(pattern)) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}
