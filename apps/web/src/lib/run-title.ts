const MAX = 72;

/** The title shown for a run: the planner's own title when there is one, else one made from the goal. */
export function titleOfRun(run: { title?: string | null; goal: string }): string {
  const t = run.title?.trim();
  return t !== undefined && t !== '' ? t : runTitle(run.goal);
}

/** A fallback title for a run (before its plan exists), taken from the goal: its first line, cut at the first full stop that leaves a real sentence, then clipped. */
export function runTitle(goal: string): string {
  const first = goal.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '';
  const sentence = /^(.{12,}?[.!?])(\s|$)/.exec(first);
  const base = (sentence?.[1] ?? first).replace(/[.!?]+$/, '');
  if (base.length <= MAX) return base === '' ? 'Untitled run' : base;
  const cut = base.slice(0, MAX - 1);
  const space = cut.lastIndexOf(' ');
  return (space > 40 ? cut.slice(0, space) : cut).trimEnd() + '…';
}
