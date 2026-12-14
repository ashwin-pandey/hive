import { useState } from 'react';
import type { ReactElement } from 'react';
import type { MemoryNote, Run, Task } from '../api/types';
import { formatClock } from '../lib/format';

export function MemoryTab(props: { run: Run; tasks: Task[]; notes: MemoryNote[] }): ReactElement {
  const { run, tasks, notes } = props;
  const [filter, setFilter] = useState<string>('all');
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const withTasks = [...new Set(notes.map((n) => n.task_id).filter((x): x is string => x !== null))]
    .map((id) => byId.get(id))
    .filter((t): t is Task => t !== undefined)
    .sort((a, b) => a.n - b.n);
  const runLevel = notes.filter((n) => n.task_id === null).length;
  const shown = notes.filter((n) => filter === 'all' || (filter === 'run' ? n.task_id === null : n.task_id === filter));
  const cats: Array<[string, string, number]> = [
    ['all', 'Everything', notes.length],
    ...(runLevel > 0 ? ([['run', 'Run-level', runLevel]] as Array<[string, string, number]>) : []),
    ...withTasks.map((t): [string, string, number] => [t.id, `t${t.n} ${t.title}`, notes.filter((n) => n.task_id === t.id).length]),
  ];
  return (
    <div data-testid="memory-tab">
      <p className="muted" style={{ margin: '0 0 12px' }}>
        What the app remembers for this run, so a fresh session never starts blind. Agents do not edit it. The
        orchestrator adds notes from each session&apos;s result. Stored in{' '}
        <span className="mono">~/.orch/runs/{run.id}/memory/</span>
      </p>
      <div className="memgrid">
        <div className="card" style={{ padding: 8 }} role="group" aria-label="Memory filter">
          {cats.map(([k, label, n]) => (
            <button
              key={k}
              type="button"
              className="memcat"
              aria-pressed={filter === k}
              data-testid={'memory-cat-' + k}
              onClick={() => setFilter(k)}
            >
              <span>{label}</span>
              <span className="muted">{n}</span>
            </button>
          ))}
        </div>
        <div className="card" data-testid="memory-entries">
          {shown.length === 0 ? (
            <p className="muted" data-testid="memory-empty">No notes yet.</p>
          ) : (
            shown.map((n) => {
              const t = n.task_id !== null ? byId.get(n.task_id) : undefined;
              return (
                <div className="mem-entry" key={n.seq} data-testid={'memory-entry-' + n.seq}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className={'chip ' + (t !== undefined ? 'c-info' : 'c-mute')}>{t !== undefined ? 't' + t.n : 'Run'}</span>
                    <span className="muted mono" style={{ fontSize: 11 }}>
                      {n.session_id.slice(0, 10)} · {formatClock(n.created_at)}
                    </span>
                  </div>
                  <div style={{ margin: '4px 0' }}>{n.text}</div>
                </div>
              );
            })
          )}
          <p className="muted" style={{ fontSize: 12, margin: '10px 0 0' }}>
            Notes are untrusted text from earlier sessions. Only the most recent notes are sent to the next session.
          </p>
        </div>
      </div>
    </div>
  );
}
