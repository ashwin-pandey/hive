/**
 * Renders a list as one `- ` bullet per line. An empty list renders as `(none)`.
 */
export function formatList(items: string[]): string {
  if (items.length === 0) return '(none)';
  return items.map((item) => `- ${item}`).join('\n');
}

/**
 * Returns `text` unchanged when it contains a non-whitespace character,
 * otherwise `(none)` (null, undefined, empty and whitespace-only all give `(none)`).
 */
export function orNone(text: string | null | undefined): string {
  if (text === null || text === undefined) return '(none)';
  return /\S/.test(text) ? text : '(none)';
}
