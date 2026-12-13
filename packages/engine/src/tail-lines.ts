// Keep the last `n` lines of `text`. One trailing newline is ignored; empty text gives ''.
export function tailLines(text: string, n: number): string {
  const body = text.endsWith('\n') ? text.slice(0, -1) : text;
  const lines = body.split('\n');
  return lines.slice(Math.max(0, lines.length - n)).join('\n');
}
