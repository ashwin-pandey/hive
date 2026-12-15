import type { ReactElement } from 'react';
import type { PlanBody, PlanTask, Run } from '../api/types';

const T = (n: number): string => `T${n}`;
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Wave of each task: 0 when it has no dependencies, else one more than its latest dependency. */
export function wavesOf(tasks: PlanTask[]): Map<number, number> {
  const byN = new Map(tasks.map((t) => [t.n, t]));
  const wave = new Map<number, number>();
  const visit = (n: number, seen: Set<number>): number => {
    const known = wave.get(n);
    if (known !== undefined) return known;
    const t = byN.get(n);
    if (t === undefined || seen.has(n)) return 0;
    seen.add(n);
    const w = t.deps.length === 0 ? 0 : 1 + Math.max(...t.deps.map((d) => visit(d, seen)));
    wave.set(n, w);
    return w;
  };
  for (const t of tasks) visit(t.n, new Set());
  return wave;
}

/** The longest chain of dependencies, first task to last. */
export function criticalPath(tasks: PlanTask[]): number[] {
  const byN = new Map(tasks.map((t) => [t.n, t]));
  const memo = new Map<number, number[]>();
  const best = (n: number, seen: Set<number>): number[] => {
    const known = memo.get(n);
    if (known !== undefined) return known;
    const t = byN.get(n);
    if (t === undefined || seen.has(n)) return [];
    seen.add(n);
    let longest: number[] = [];
    for (const d of t.deps) {
      const p = best(d, seen);
      if (p.length > longest.length) longest = p;
    }
    const path = [...longest, n];
    memo.set(n, path);
    return path;
  };
  let out: number[] = [];
  for (const t of tasks) {
    const p = best(t.n, new Set());
    if (p.length > out.length) out = p;
  }
  return out;
}

function contractLine(t: PlanTask): string {
  const checks = t.contract.checks.map((c) => c.label !== '' ? c.label : c.argv.join(' '));
  const scope = t.contract.scope.allow.length > 0 ? ['scope ' + t.contract.scope.allow.join(', ')] : [];
  return [...checks, ...scope].join(' · ');
}

/** What the planner produced, laid out for review: goal and gates, phases, execution order, and each task's exit contract. */
export function PlanOverview(props: { run: Run; body: PlanBody }): ReactElement {
  const { run, body } = props;
  const tasks = [...body.tasks].sort((a, b) => a.n - b.n);
  const wave = wavesOf(tasks);
  const waveCount = tasks.length === 0 ? 0 : Math.max(...wave.values()) + 1;
  const phases = [...new Set(tasks.map((t) => t.phase))];
  const path = criticalPath(tasks);
  const sections: [string, string][] = [
    ['Goal', run.goal],
    ['Quality gates', 'Every task has an exit contract. Hive runs it, then a QA agent reviews the diff in a fresh session. Only then does the task merge.'],
    ['Size', `${plural(tasks.length, 'task')} in ${plural(phases.length, 'phase')}, run in ${plural(waveCount, 'wave')}.`],
  ];

  return (
    <>
      <section className="card" data-testid="plan-sections">
        {sections.map(([title, text], i) => (
          <div key={title} className="sec3">
            <span className="num">{i + 1}</span>
            <div><h3>{title}</h3><p style={{ margin: '4px 0 0' }}>{text}</p></div>
          </div>
        ))}
      </section>

      <section className="card" data-testid="plan-phases">
        <h2 style={{ marginBottom: 6 }}>Phases</h2>
        {phases.map((p, i) => (
          <div key={p} className="row" style={{ padding: '8px 0', borderTop: i === 0 ? 'none' : '1px solid var(--border)' }}>
            <div style={{ flex: 1 }}>
              <b>{`Phase ${i + 1} · ${p}`}</b>
              <div className="muted" style={{ fontSize: 12 }}>{plural(tasks.filter((t) => t.phase === p).length, 'task')}</div>
            </div>
          </div>
        ))}
      </section>

      <section className="card" data-testid="plan-waves">
        <h2 style={{ marginBottom: 10 }}>Execution order</h2>
        <div className="waves">
          {Array.from({ length: waveCount }, (_, w) => (
            <div key={w} className="wave">
              <b>{`Wave ${w + 1}`}</b>
              <div className="muted w">{w === 0 ? 'Can start at once' : 'Starts when its dependencies merge'}</div>
              {tasks.filter((t) => wave.get(t.n) === w).map((t) => (
                <div key={t.n} style={{ marginTop: 8 }}>
                  <span className="mono">{T(t.n)}</span> {t.title}
                  <div className="muted" style={{ fontSize: 11 }}>{t.deps.length > 0 ? 'needs ' + [...t.deps].sort((a, b) => a - b).map(T).join(', ') : 'no dependencies'}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 12.5, margin: '10px 0 0' }}>
          {path.length > 1 ? `Critical path: ${path.map(T).join(' → ')}. ` : ''}
          Tasks in the same wave run in parallel, up to the session caps. A task starts when its own dependencies are merged.
        </p>
      </section>

      <section className="card" data-testid="plan-tasks">
        <h2 style={{ marginBottom: 6 }}>Tasks and exit contracts</h2>
        {tasks.map((t) => (
          <div key={t.n} className="sec3" data-testid={'plan-task-' + t.n}>
            <span className="mono">{T(t.n)}</span>
            <div style={{ flex: 1 }}>
              <b>{t.title}</b>
              <div className="mono muted" style={{ fontSize: 11.5 }}>{contractLine(t)}</div>
            </div>
            <span className="muted" style={{ fontSize: 12 }}>{t.phase}</span>
          </div>
        ))}
      </section>
    </>
  );
}
