import type { Api } from '../api/create-api';
import type { Session, SessionDetail } from '../api/types';
import type { PendingFetch, SnapshotPatch } from './types';

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

function withoutLogTail(detail: SessionDetail): Session {
  const session: Partial<SessionDetail> = { ...detail };
  delete session.log_tail;
  return session as Session;
}

/** Performs the GET that matches one pending refetch key and returns the snapshot patch for it. Errors propagate. */
export async function fetchForKey(api: Api, key: PendingFetch): Promise<SnapshotPatch> {
  switch (key.kind) {
    case 'run': {
      const run = await api.getRun(key.id);
      return { runs: { [key.id]: run } };
    }
    case 'task': {
      const task = await api.getTask(key.id);
      return { tasks: { [key.id]: task } };
    }
    case 'session': {
      const detail = await api.getSession(key.id, 200);
      return { sessions: { [key.id]: withoutLogTail(detail) } };
    }
    case 'plan': {
      const detail = await api.getPlan(key.id);
      return { plans: { [key.id]: detail } };
    }
    case 'checks': {
      const page = await api.listTaskChecks(key.id, { limit: 200 });
      return { checks: { [key.id]: page.items } };
    }
    case 'findings': {
      const page = await api.listTaskFindings(key.id, { limit: 200 });
      return { findings: { [key.id]: page.items } };
    }
    case 'accounts': {
      const page = await api.listAccounts({ limit: 200 });
      return { accounts: byId(page.items) };
    }
    case 'profiles': {
      const page = await api.listProfiles(key.id, { limit: 200 });
      return { profiles: byId(page.items) };
    }
  }
}
