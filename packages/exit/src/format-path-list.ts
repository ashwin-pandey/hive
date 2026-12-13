export function formatPathList(header: string, lines: string[], limit: number = 50): string {
  const out: string[] = [header, ...lines.slice(0, limit)];
  if (lines.length > limit) {
    out.push(`... and ${lines.length - limit} more`);
  }
  return out.join('\n');
}
