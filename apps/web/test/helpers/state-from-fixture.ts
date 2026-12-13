import type { AppState } from '../../src/state/types';
import { loadFixture } from './fixtures';
import type { FixtureName } from './fixtures';

export function emptyState(): AppState {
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

/** Builds the state the console would hold after loading everything the fixture contains. conn is 'live'. */
export function stateFromFixture(name: FixtureName): AppState {
  const fx = loadFixture(name);
  const s = emptyState();
  s.conn = 'live';
  for (const r of fx.responses) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b = r.body as any;
    const path = r.path;
    switch (r.operationId) {
      case 'listEvents': s.lastEventId = b.newest_id; break;
      case 'getGithubStatus': s.github = b; break;
      case 'getSettings': s.settings = b; break;
      case 'getRun': s.runs[b.id] = b; break;
      case 'listRuns':
        for (const run of b.items) { s.runs[run.id] = run; s.runOrder.push(run.id); }
        s.runsTotal = b.total;
        break;
      case 'listTasks': {
        const runId = path.split('/')[3] as string;
        for (const t of b.items) s.tasks[t.id] = t;
        s.tasksLoaded[runId] = true;
        break;
      }
      case 'listSessions': for (const x of b.items) s.sessions[x.id] = x; break;
      case 'listMemoryNotes': s.memory[path.split('/')[3] as string] = b.items; break;
      case 'listAccounts': for (const a of b.items) s.accounts[a.id] = a; break;
      case 'listProfiles': for (const p of b.items) s.profiles[p.id] = p; break;
      case 'listTaskChecks': s.checks[path.split('/')[3] as string] = b.items; break;
      case 'listTaskFindings': s.findings[path.split('/')[3] as string] = b.items; break;
      case 'getPlan': s.plans[b.plan.run_id] = b; break;
      default: break;
    }
  }
  return s;
}
