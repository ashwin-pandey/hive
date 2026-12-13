import type { AppState } from './types';

export function initialState(): AppState {
  return {
    conn: 'idle',
    lastEventId: 0,
    ring: [],
    runs: {},
    runOrder: [],
    runsTotal: 0,
    tasks: {},
    tasksLoaded: {},
    sessions: {},
    checks: {},
    findings: {},
    memory: {},
    plans: {},
    accounts: {},
    profiles: {},
    settings: null,
    github: null,
    notices: [],
    pending: [],
    lastTickGap: null,
  };
}
