import { useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../api/use-api';
import type { Session } from '../api/types';

function byStart(a: Session, b: Session): number {
  if (a.started_at !== b.started_at) return a.started_at < b.started_at ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

export function SessionLog(props: { sessions: Session[] }): ReactElement {
  const api = useApi();
  const [picked, setPicked] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const [tail, setTail] = useState('');

  const sorted = useMemo(() => [...props.sessions].sort(byStart), [props.sessions]);
  const last = sorted[sorted.length - 1];
  const selectedSession = (picked !== null ? sorted.find((s) => s.id === picked) : undefined) ?? last;
  const selectedId = selectedSession?.id ?? null;
  const selectedState = selectedSession?.state;
  const selectedEndedAt = selectedSession?.ended_at;

  useEffect(() => {
    if (selectedId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const detail = await api.getSession(selectedId, 200);
        if (!cancelled) setTail(detail.log_tail);
      } catch {
        if (!cancelled) setTail('Could not load the log.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, selectedId, selectedState, selectedEndedAt, refreshCounter]);

  if (selectedSession === undefined) {
    return (
      <section data-testid="task-session-log" className="stack">
        <h3>Session log</h3>
        <p data-testid="task-session-empty">No session yet.</p>
      </section>
    );
  }

  return (
    <section data-testid="task-session-log" className="stack">
      <h3>Session log</h3>
      <label htmlFor="task-session-select">Session</label>
      <select
        id="task-session-select"
        data-testid="task-session-select"
        className="input"
        value={selectedSession.id}
        onChange={(e) => setPicked(e.target.value)}
      >
        {sorted.map((s) => (
          <option key={s.id} value={s.id}>
            {s.role} attempt {s.attempt}, {s.state}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn btn-secondary"
        data-testid="session-log-refresh"
        onClick={() => setRefreshCounter((n) => n + 1)}
      >
        Refresh
      </button>
      <pre className="pre mono" data-testid="session-log-tail">{tail}</pre>
    </section>
  );
}
