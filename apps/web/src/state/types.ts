import type { Account, CheckResult, EventRow, Finding, GithubStatus, MemoryNote, PlanDetail, Profile, Run, Session, Settings, Task } from '../api/types';
export type Conn = 'idle' | 'loading' | 'live' | 'reconnecting' | 'offline';
export type PendingFetch =
  | { kind: 'run'; id: string } | { kind: 'task'; id: string } | { kind: 'session'; id: string }
  | { kind: 'plan'; id: string } | { kind: 'checks'; id: string } | { kind: 'findings'; id: string }
  | { kind: 'accounts' } | { kind: 'profiles'; id: string };
export interface AppState {
  conn: Conn;
  lastEventId: number;
  ring: EventRow[];
  runs: Record<string, Run>;
  runOrder: string[];
  runsTotal: number;
  tasks: Record<string, Task>;
  tasksLoaded: Record<string, true>;
  sessions: Record<string, Session>;
  checks: Record<string, CheckResult[]>;
  findings: Record<string, Finding[]>;
  memory: Record<string, MemoryNote[]>;
  plans: Record<string, PlanDetail>;
  accounts: Record<string, Account>;
  profiles: Record<string, Profile>;
  settings: Settings | null;
  github: GithubStatus | null;
  notices: Array<{ id: number; text: string; run_id: string | null }>;
  pending: PendingFetch[];
  lastTickGap: { gap_ms: number; ts: string } | null;
}
export type SnapshotPatch = Partial<Pick<AppState, 'runs' | 'runOrder' | 'runsTotal' | 'tasks' | 'tasksLoaded' | 'sessions'
  | 'checks' | 'findings' | 'memory' | 'plans' | 'accounts' | 'profiles' | 'settings' | 'github'>>;
export type Action =
  | { type: 'reset' }
  | { type: 'conn'; conn: Conn }
  | { type: 'snapshot'; patch: SnapshotPatch; startedAtEventId: number }
  | { type: 'event'; event: EventRow }
  | { type: 'pending_done'; key: PendingFetch };
