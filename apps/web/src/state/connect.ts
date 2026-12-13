import type { Api } from '../api/create-api';
import { EVENT_KINDS } from '../api/event-kinds';
import type { EventRow, RunState } from '../api/types';
import type { Action, AppState } from './types';

export interface EventSourceLike {
  readyState: number;
  addEventListener(type: string, listener: (e: { data?: string }) => void): void;
  close(): void;
}
export interface ConnectDeps {
  api: Api;
  dispatch: (action: Action) => void;
  getState: () => AppState;
  createEventSource: (url: string) => EventSourceLike;
  stateFilter?: RunState | null;
}
export interface Connection {
  ready: Promise<void>;
  close(): void;
}

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

function parse(data: string | undefined): unknown {
  if (data === undefined) return undefined;
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return undefined;
  }
}

export function connect(deps: ConnectDeps): Connection {
  const { api, getState, createEventSource, stateFilter } = deps;
  let closed = false;
  let current: EventSourceLike | null = null;

  const dispatch = (action: Action): void => {
    if (!closed) deps.dispatch(action);
  };

  function openStream(): void {
    const es = createEventSource('/v1/events/stream?after=' + getState().lastEventId);
    current = es;
    const active = (): boolean => !closed && current === es;

    es.addEventListener('open', () => {
      if (active()) dispatch({ type: 'conn', conn: 'live' });
    });
    for (const kind of EVENT_KINDS) {
      if (kind === 'error') continue;
      es.addEventListener(kind, (e) => {
        if (!active()) return;
        const event = parse(e.data);
        if (event && typeof event === 'object') dispatch({ type: 'event', event: event as EventRow });
      });
    }
    es.addEventListener('error', (e) => {
      if (!active()) return;
      if (e.data === undefined) {
        dispatch({ type: 'conn', conn: es.readyState === 2 ? 'offline' : 'reconnecting' });
        return;
      }
      const body = parse(e.data);
      if (!body || typeof body !== 'object') return;
      const obj = body as Record<string, unknown>;
      if (obj['code'] === 'replay_too_large') {
        es.close();
        current = null;
        void boot();
      } else if ('kind' in obj && 'payload' in obj) {
        dispatch({ type: 'event', event: body as EventRow });
      }
    });
  }

  async function boot(): Promise<void> {
    if (closed) return;
    dispatch({ type: 'reset' });
    dispatch({ type: 'conn', conn: 'loading' });
    try {
      const history = await api.listEvents({ limit: 1 });
      const newest = history.newest_id;
      const [runs, accounts, settings, github] = await Promise.all([
        api.listRuns({ limit: 50, offset: 0, ...(stateFilter ? { state: stateFilter } : {}) }),
        api.listAccounts({ limit: 200 }),
        api.getSettings(),
        api.getGithubStatus(),
      ]);
      const profilePages = await Promise.all(
        accounts.items.map((a) => api.listProfiles(a.id, { limit: 200 })),
      );
      if (closed) return;
      dispatch({
        type: 'snapshot',
        startedAtEventId: newest,
        patch: {
          runs: byId(runs.items),
          runOrder: runs.items.map((r) => r.id),
          runsTotal: runs.total,
          accounts: byId(accounts.items),
          profiles: byId(profilePages.flatMap((p) => p.items)),
          settings,
          github,
        },
      });
    } catch {
      dispatch({ type: 'conn', conn: 'offline' });
      return;
    }
    if (closed) return;
    openStream();
  }

  const ready = boot().catch(() => undefined);

  return {
    ready,
    close() {
      closed = true;
      current?.close();
      current = null;
    },
  };
}
