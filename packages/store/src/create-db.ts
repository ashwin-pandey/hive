import type { Db, Reads, Tx } from '@orch/core/ports';
import { openDatabase } from './open-database';
import { createTxRunner } from './create-tx-runner';
import { createRunRepo } from './repos/create-run-repo';
import { createPlanRepo } from './repos/create-plan-repo';
import { createTaskRepo } from './repos/create-task-repo';
import { createTaskDepRepo } from './repos/create-task-dep-repo';
import { createAccountRepo } from './repos/create-account-repo';
import { createProfileRepo } from './repos/create-profile-repo';
import { createSessionRepo } from './repos/create-session-repo';
import { createSessionStatsRepo } from './repos/create-session-stats-repo';
import { createCheckResultRepo } from './repos/create-check-result-repo';
import { createFindingRepo } from './repos/create-finding-repo';
import { createEventRepo } from './repos/create-event-repo';
import { createSettingRepo } from './repos/create-setting-repo';
import { createRepoPolicyRepo } from './repos/create-repo-policy-repo';
import { createIdempotencyRepo } from './repos/create-idempotency-repo';

export interface StoreDb extends Db {
  close(): void;
}

const READ_NAMES: readonly string[] = [
  'getRun',
  'listRuns',
  'getTask',
  'listTasks',
  'listTaskDeps',
  'getSession',
  'listSessions',
  'listSessionsForScheduling',
  'getAccount',
  'listAccounts',
  'getProfile',
  'listProfiles',
  'getSettings',
  'getRepoPolicy',
  'getLatestPlan',
  'listChecks',
  'listFindings',
  'pageRuns',
  'pageTasks',
  'pageChecks',
  'pageFindings',
  'pageSessions',
  'pageAccounts',
  'pageProfiles',
  'listPlans',
  'getPlanByVersion',
  'listEventsAfter',
  'newestEventId',
  'taskCounts',
  'sessionsUsed',
  'countActiveRuns',
  'getIdempotency',
];

export function createDb(path: string): StoreDb {
  const raw = openDatabase(path);
  const base: Record<string, unknown> = Object.assign(
    {},
    createRunRepo(raw),
    createPlanRepo(raw),
    createTaskRepo(raw),
    createTaskDepRepo(raw),
    createAccountRepo(raw),
    createProfileRepo(raw),
    createSessionRepo(raw),
    createSessionStatsRepo(raw),
    createCheckResultRepo(raw),
    createFindingRepo(raw),
    createEventRepo(raw),
    createSettingRepo(raw),
    createRepoPolicyRepo(raw),
    createIdempotencyRepo(raw),
  );
  const tx = createTxRunner(raw, base as unknown as Omit<Tx, 'afterCommit'>);
  const read = Object.fromEntries(READ_NAMES.map((name) => [name, base[name]])) as unknown as Reads;
  return {
    tx,
    read,
    close: () => {
      raw.close();
    },
  };
}
