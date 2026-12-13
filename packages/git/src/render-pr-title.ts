const MAX_LINE = 72;
const KEEP = 69;

export function renderPrTitle(input: { ticket: string | null; goal: string }): string {
  const goal = typeof input.goal === 'string' ? input.goal : '';
  const first = goal.split(/\r?\n/)[0] ?? '';
  let line = first.trim();
  if (line.length > MAX_LINE) {
    line = line.slice(0, KEEP) + '...';
  }
  return input.ticket ? input.ticket + ': ' + line : line;
}
