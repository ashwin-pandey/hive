/**
 * Normalize one prompt variable value before truncation.
 *
 * 1. `\r\n` and lone `\r` become `\n`.
 * 2. NUL characters are removed.
 * 3. Trailing newlines are removed.
 *
 * Leading whitespace and inner text are preserved. The result may be empty.
 */
export function normalizeValue(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/\n+$/, '');
}
