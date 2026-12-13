// Keep only the last `max` characters of `text`; shorter text is returned unchanged.
export function tailChars(text: string, max: number): string {
  return text.length > max ? text.slice(-max) : text;
}
