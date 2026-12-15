import { useState } from 'react';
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

/** The first sentence of a task description, clipped, for the phase overview. */
export function firstSentence(text: string, max = 170): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const m = /^(.+?[.!?])(\s|$)/.exec(flat);
  const one = m?.[1] ?? flat;
  return one.length <= max ? one : one.slice(0, max - 1).trimEnd() + '…';
}

function checkText(c: PlanTask['contract']['checks'][number]): string {
  const cmd = c.argv.join(' ');
  const exp = c.expect.stdout_contains !== undefined ? `, output contains "${c.expect.stdout_contains}"` : c.expect.exit !== undefined ? `, exit ${c.expect.exit}` : '';
  return `${cmd}${exp}`;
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
        <h2 style={{ marginBottom: 6 }}>What will be built</h2>
        <p className="muted" style={{ margin: '0 0 8px' }}>Phase by phase, in plan order. Each line is one task; open the task below for the full instructions.</p>
        {phases.map((p, i) => (
          <div key={p} style={{ padding: '8px 0', borderTop: i === 0 ? 'none' : '1px solid var(--border)' }} data-testid={'plan-phase-' + i}>
            <b>{`Phase ${i + 1} · ${p}`}</b>
            <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{plural(tasks.filter((t) => t.phase === p).length, 'task')}</span>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {tasks.filter((t) => t.phase === p).map((t) => (
                <li key={t.n} style={{ margin: '3px 0' }}><span className="mono">{T(t.n)}</span> <b>{t.title}</b><span className="muted"> — {firstSentence(t.description)}</span></li>
              ))}
            </ul>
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

      <TaskDetails tasks={tasks} />
    </>
  );
}


/** Every task with its full instructions, the files it may touch and what must pass before it merges. */
function TaskDetails(props: { tasks: PlanTask[] }): ReactElement {
  const { tasks } = props;
  const [open, setOpen] = useState<boolean>(tasks.length <= 6);
  const [version, setVersion] = useState(0);
  const toggle = (next: boolean): void => {
    setOpen(next);
    setVersion((v) => v + 1);
  };
  return (
    <section className="card" data-testid="plan-tasks">
      <div className="row" style={{ marginBottom: 6 }}>
        <h2>Tasks, instructions and exit contracts</h2>
        <span className="sp" />
        <button type="button" className="btn sm" data-testid="plan-tasks-toggle" onClick={() => toggle(!open)}>{open ? 'Collapse all' : 'Expand all'}</button>
      </div>
      {tasks.map((t) => (
        <details key={`${t.n}-${version}`} open={open} className="sec3" style={{ display: 'block' }} data-testid={'plan-task-' + t.n}>
          <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
            <span className="mono">{T(t.n)}</span> <b>{t.title}</b>
            <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{t.phase}{t.deps.length > 0 ? ' · after ' + [...t.deps].sort((a, b) => a - b).map(T).join(', ') : ''}</span>
          </summary>
          <div style={{ margin: '8px 0 0 0' }} className="stack">
            <div>
              <div className="muted" style={{ fontSize: 12 }}>What it does</div>
              <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }} data-testid={'plan-task-desc-' + t.n}>{t.description}</p>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Files it may change</div>
              <div className="mono" style={{ fontSize: 12 }}>{t.contract.scope.allow.length > 0 ? t.contract.scope.allow.join(', ') : 'none'}</div>
            </div>
            {t.contract.creates.length > 0 ? (
              <div>
                <div className="muted" style={{ fontSize: 12 }}>New files</div>
                <div className="mono" style={{ fontSize: 12 }}>{t.contract.creates.join(', ')}</div>
              </div>
            ) : null}
            {t.contract.protected.length > 0 ? (
              <div>
                <div className="muted" style={{ fontSize: 12 }}>Must stay unchanged</div>
                <div className="mono" style={{ fontSize: 12 }}>{t.contract.protected.join(', ')}</div>
              </div>
            ) : null}
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Done when these pass</div>
              <ul style={{ margin: '2px 0 0', paddingLeft: 18 }}>
                {t.contract.checks.map((c) => (
                  <li key={c.id}>{c.label} <span className="mono muted" style={{ fontSize: 11.5 }}>{checkText(c)}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      ))}
    </section>
  );
}
