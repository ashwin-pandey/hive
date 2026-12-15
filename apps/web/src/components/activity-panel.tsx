import { useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../api/use-api';
import type { Account, Profile, Run, Session, Task } from '../api/types';
import { elapsedText, feedFromLogTail, isActiveSession } from '../lib/activity';
import type { FeedLine } from '../lib/activity';

const POLL_MS = 2000;
const ROLE_LABEL: Record<string, string> = { planner: 'Planner', builder: 'Builder', qa: 'QA' };
const OUTCOME_TONE: Record<string, string> = { done: 'c-good', passed: 'c-good', failed: 'c-bad', crashed: 'c-bad', limit_hit: 'c-warn', killed_cancel: 'c-warn' };

function byStartDesc(a: Session, b: Session): number {
  return a.started_at === b.started_at ? (a.id < b.id ? 1 : -1) : a.started_at < b.started_at ? 1 : -1;
}

/** What the agents are doing right now: every session of the run, and a live feed of the one that is running (or ran last). */
export function ActivityPanel(props: {
  run: Run;
  sessions: Session[];
  tasks: Task[];
  accounts: Account[];
  profiles: Profile[];
  nowMs: number;
}): ReactElement {
  const api = useApi();
  const sorted = useMemo(() => [...props.sessions].sort(byStartDesc), [props.sessions]);
  const [picked, setPicked] = useState<string | null>(null);
  const live = sorted.find(isActiveSession);
  const current = (picked !== null ? sorted.find((s) => s.id === picked) : undefined) ?? live ?? sorted[0];
  const [feed, setFeed] = useState<FeedLine[]>([]);
  const [feedError, setFeedError] = useState(false);
  const currentId = current?.id ?? null;
  const currentActive = current !== undefined && isActiveSession(current);
  const currentState = current?.state;

  useEffect(() => {
    if (currentId === null) {
      setFeed([]);
      return;
    }
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const detail = await api.getSession(currentId, 120);
        if (cancelled) return;
        setFeed(feedFromLogTail(detail.log_tail).slice(-40));
        setFeedError(false);
      } catch {
        if (!cancelled) setFeedError(true);
      }
    };
    void load();
    if (!currentActive) return () => { cancelled = true; };
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [api, currentId, currentActive, currentState]);

  const profileOf = (s: Session): Profile | undefined => props.profiles.find((p) => p.id === s.profile_id);
  const accountOf = (s: Session): Account | undefined => {
    const p = profileOf(s);
    return p === undefined ? undefined : props.accounts.find((a) => a.id === p.account_id);
  };
  const where = (s: Session): string => {
    if (s.task_id === null) return s.role === 'planner' ? 'Planning the run' : 'Run';
    const t = props.tasks.find((x) => x.id === s.task_id);
    return t !== undefined ? `Task ${t.n}: ${t.title}` : s.task_id;
  };

  return (
    <section className="card stack" style={{ gap: 10 }} data-testid="activity-panel" aria-label="What the agents are doing">
      <div className="row wrapf">
        <h2>What the agents are doing</h2>
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>{live !== undefined ? 'Live' : 'Idle'}</span>
      </div>
      {sorted.length === 0 ? (
        <p className="muted" data-testid="activity-empty" style={{ margin: 0 }}>
          {props.run.state === 'planning' ? 'Waiting for the planner to start.' : 'No agent has run yet.'}
        </p>
      ) : (
        <>
          <ul className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 4 }} data-testid="activity-sessions">
            {sorted.slice(0, 6).map((s) => {
              const account = accountOf(s);
              const active = isActiveSession(s);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    className="row wrapf"
                    data-testid={'activity-session-' + s.id}
                    aria-pressed={current?.id === s.id}
                    onClick={() => setPicked(s.id)}
                    style={{ width: '100%', textAlign: 'left', gap: 8, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--line, #e5e7eb)', background: current?.id === s.id ? 'var(--blue-soft)' : 'transparent' }}
                  >
                    <span className={'chip ' + (active ? 'c-info' : OUTCOME_TONE[s.outcome ?? ''] ?? '')}>{active ? 'Running' : (s.outcome ?? s.state)}</span>
                    <b>{ROLE_LABEL[s.role] ?? s.role}</b>
                    <span className="muted">{where(s)}</span>
                    <span className="sp" />
                    <span className="muted mono" style={{ fontSize: 12 }}>
                      {(s.model_used ?? profileOf(s)?.model ?? '') + (account !== undefined ? ' · ' + account.label : '')} · {elapsedText(s.started_at, s.ended_at, props.nowMs)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="pre mono" data-testid="activity-feed" style={{ maxHeight: 260, overflow: 'auto', fontSize: 12.5 }}>
            {feedError ? (
              <div>Could not load the live feed.</div>
            ) : feed.length === 0 ? (
              <div className="muted">{currentActive ? 'Started, waiting for the first output…' : 'No output recorded for this session.'}</div>
            ) : (
              feed.map((l, i) => (
                <div key={i} data-tone={l.tone} style={{ color: l.tone === 'bad' ? 'var(--rust-ink)' : l.tone === 'good' ? 'var(--leaf-ink)' : undefined }}>
                  {l.text}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}
