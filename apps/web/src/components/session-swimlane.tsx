import { useState } from 'react';
import type { ReactElement } from 'react';
import type { Account, Profile, Session, Task } from '../api/types';

type Kind = 'plan' | 'run' | 'qa' | 'pass' | 'fail';
const KS: Record<Kind, [string, string, string]> = {
  plan: ['#ECEAE2', '#3F3E37', '#DCD9CE'],
  run: ['#2A66F2', '#fff', '#2A66F2'],
  qa: ['#FFE282', '#5C3C0B', '#F2A500'],
  pass: ['#CDEBD5', '#17692C', '#9FD3AE'],
  fail: ['#F6CDBF', '#B23F1E', '#E9A793'],
};

const MIN = 60000;
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 360, 720, 1440];

function kindOf(s: Session): Kind {
  if (s.role === 'planner') return 'plan';
  const live = s.state === 'starting' || s.state === 'running';
  if (live) return s.role === 'qa' ? 'qa' : 'run';
  if (s.role === 'qa' && s.verdict !== null) return s.verdict === 'pass' ? 'pass' : 'fail';
  return s.outcome === 'done' ? 'pass' : 'fail';
}

function clock(ms: number): string {
  const d = new Date(ms);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

const ZOOMS: Array<[string, number | null]> = [['Full run', null], ['Last 20 min', 20], ['Last 8 min', 8]];

export function SessionSwimlane(props: {
  sessions: Session[];
  tasks: Task[];
  profiles: Profile[];
  accounts: Account[];
  nowMs: number;
  selectedSessionId?: string | null;
  onSelect: (taskId: string | null) => void;
}): ReactElement {
  const { sessions, tasks, profiles, accounts, nowMs } = props;
  const [zoom, setZoom] = useState<number | null>(null);
  const [folded, setFolded] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);

  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const starts = sessions.map((s) => Date.parse(s.started_at));
  const t0 = starts.length === 0 ? nowMs : Math.min(...starts);
  const endOf = (s: Session): number => (s.ended_at !== null ? Date.parse(s.ended_at) : nowMs);
  const tEnd = Math.max(nowMs, ...sessions.map(endOf));
  const w1 = tEnd;
  const w0 = zoom === null ? t0 : Math.max(t0, tEnd - zoom * MIN);
  const span = Math.max(w1 - w0, MIN);
  const pos = (ms: number): number => ((ms - w0) / span) * 100;

  const laneIds: string[] = [];
  for (const s of sessions) if (!laneIds.includes(s.profile_id)) laneIds.push(s.profile_id);

  const spanMin = span / MIN;
  const step = STEPS.find((x) => spanMin / x <= 8) ?? 1440;
  const ticks: number[] = [];
  const firstTick = Math.ceil(w0 / (step * MIN)) * step * MIN;
  for (let m = firstTick; m <= w1; m += step * MIN) ticks.push(m);

  const hovered = sessions.find((s) => s.id === hover);
  const label = (s: Session): string => {
    const t = s.task_id !== null ? taskById.get(s.task_id) : undefined;
    return t !== undefined ? 't' + t.n : s.role === 'planner' ? 'Plan' : s.role;
  };

  return (
    <div className="card" data-testid="session-swimlane">
      <div className="section-head">
        <h2>Sessions by agent</h2>
        <span className="hint-inline">One bar is one session. Click a bar to inspect its task, click a name to fold a lane.</span>
        <span className="sp" />
        <div className="row" style={{ gap: 6 }}>
          {ZOOMS.map(([name, v]) => (
            <button
              key={name}
              type="button"
              className="pill"
              aria-pressed={zoom === v}
              style={{ padding: '3px 10px', fontSize: 12 }}
              onClick={() => setZoom(v)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {sessions.length === 0 ? (
        <p className="muted" data-testid="swimlane-empty">No sessions yet.</p>
      ) : (
        <>
          <div className="ticks" aria-hidden="true">
            {ticks.map((m) => (
              <span key={m} style={{ left: pos(m) + '%' }}>{clock(m)}</span>
            ))}
          </div>
          {laneIds.map((pid) => {
            const p = profileById.get(pid);
            const acc = p !== undefined ? accountById.get(p.account_id) : undefined;
            const isFolded = folded.includes(pid);
            const name = acc !== undefined && p !== undefined ? `${acc.label} · ${p.model}` : pid;
            const roles = p !== undefined ? p.roles.join(' + ') : '';
            return (
              <div className="lane" key={pid} data-testid={'lane-' + pid}>
                <button
                  type="button"
                  aria-expanded={!isFolded}
                  onClick={() => setFolded((f) => (f.includes(pid) ? f.filter((x) => x !== pid) : [...f, pid]))}
                >
                  {name}
                  <small>{roles}</small>
                </button>
                <div className={'track' + (isFolded ? ' folded' : '')}>
                  {nowMs >= w0 && nowMs <= w1 ? <span className="now" style={{ left: pos(nowMs) + '%' }} /> : null}
                  {isFolded
                    ? null
                    : sessions
                        .filter((s) => s.profile_id === pid && endOf(s) > w0 && Date.parse(s.started_at) < w1)
                        .map((s) => {
                          const a = Math.max(Date.parse(s.started_at), w0);
                          const b = Math.min(endOf(s), w1);
                          const k = KS[kindOf(s)];
                          return (
                            <button
                              key={s.id}
                              type="button"
                              className="b"
                              data-testid={'bar-' + s.id}
                              aria-label={`${label(s)} ${s.role} session ${s.id}`}
                              style={{ left: pos(a) + '%', width: Math.max(pos(b) - pos(a), 0.6) + '%', background: k[0], color: k[1], borderColor: k[2] }}
                              onMouseEnter={() => setHover(s.id)}
                              onMouseLeave={() => setHover(null)}
                              onFocus={() => setHover(s.id)}
                              onBlur={() => setHover(null)}
                              onClick={() => props.onSelect(s.task_id)}
                            >
                              {label(s)}
                            </button>
                          );
                        })}
                </div>
              </div>
            );
          })}
        </>
      )}
      <div className="hov" aria-live="polite" data-testid="swimlane-hover">
        {hovered !== undefined ? (
          <>
            <b>{label(hovered)} · {hovered.role}</b>{' '}
            <span className="muted">
              {hovered.outcome ?? hovered.state} · started {clock(Date.parse(hovered.started_at))} ·{' '}
              {Math.max(1, Math.round((endOf(hovered) - Date.parse(hovered.started_at)) / MIN))} min ·{' '}
              {hovered.id.slice(0, 10)} · {Math.round(hovered.tokens_in / 1000)}k in / {Math.round(hovered.tokens_out / 1000)}k out
            </span>
          </>
        ) : (
          <>
            <b>Hover a bar</b> <span className="muted">to see what that session did, how long it ran and what it cost.</span>
          </>
        )}
      </div>
      <div className="leg">
        <span><i style={{ background: '#ECEAE2' }} />Plan</span>
        <span><i style={{ background: '#2A66F2' }} />Building</span>
        <span><i style={{ background: '#FFE282' }} />QA running</span>
        <span><i style={{ background: '#CDEBD5' }} />Passed</span>
        <span><i style={{ background: '#F6CDBF' }} />Failed, sent back</span>
        <span><i style={{ borderLeft: '1px dashed #8E8B7E', borderRadius: 0, width: 0, height: 12 }} />Now</span>
      </div>
    </div>
  );
}
