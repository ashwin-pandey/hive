/**
 * Cut a text to at most `max` characters, appending U+2026 (…) when it was cut.
 * Length is the JavaScript string length; no trimming or surrogate handling.
 */
export function truncate(text: string, max: number): string {
  if (text.length > max) {
    return text.slice(0, max) + '…';
  }
  return text;
}
