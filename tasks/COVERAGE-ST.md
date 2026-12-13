# Coverage: store (ST)

Source: `foundation/COMPONENTS.md` (store), `foundation/schema.sql` (seeded as `packages/store/migrations/001_init.sql`), `foundation/engine-spec.md` sections 3 and 4 (transactions, compare-and-set, `afterCommit`), `foundation/ports.ts` section 13 (`Reads`, `Tx`, `Db`), `foundation/types.ts` (row shapes), `00-v1-decisions.md` B8. Cards ST-100..ST-120 (21 cards). Tests live under `tests/packages/store/test/`; all were run against a throwaway reference implementation with Vitest (176 tests, all passing) before the cards were written.

| Export or behavior | Card | Notes |
| --- | --- | --- |
| `createDb(path): Db` plus `close()` (`StoreDb`) | ST-120 | `db.read` has exactly the 32 read methods and no write method; `Tx` has all 32 reads, 21 writes and `afterCommit`; file persistence across reopen |
| `Db.tx`: BEGIN IMMEDIATE, commit, rollback, rejects a returned Promise (`createTxRunner`) | ST-103 | nested call joins the outer transaction; second connection is blocked while a transaction is open |
| `Tx.afterCommit` (runs after COMMIT only, in order, hook errors ignored) | ST-103, ST-120 | engine-spec T5 and sse-spec: broadcast only after commit |
| Compare-and-set `updateTask`, `updateRun`, `updateSession` (engine-spec T3) | ST-106, ST-104, ST-110 | `true` only when exactly one row changed; wrong expected state, missing row: `false`; empty patch; disallowed column throws; CHECK violation throws |
| `CasFailure` and `applyTaskEvent` / `applyRunEvent` / `applySessionEvent` | none (engine package) | the store only provides the boolean CAS result |
| Migration `001_init.sql` installed once (`applyMigrations`) | ST-100 | `schema_version` row 1; second call is a no-op |
| Schema model cases of `validate-schema.mjs` (bad enums, bad ids, run branch rule, task id rule, FK on, event delete and update blocked, bad event kind, bad setting key) | ST-100 | test asserts the same rejections through better-sqlite3 |
| Pragmas WAL, synchronous NORMAL, foreign_keys ON, busy_timeout 5000 on every open; parent folder creation (`openDatabase`) | ST-102 | |
| `buildSetClause` (shared SET-clause builder, column allow-list) | ST-101 | internal helper used by the update methods |
| `getRun`, `listRuns`, `pageRuns`, `countActiveRuns`, `insertRun` (`createRunRepo`) | ST-104 | `fast_test` JSON column parsed; paging order created_at desc |
| `getLatestPlan`, `listPlans`, `getPlanByVersion`, `insertPlan` (`createPlanRepo`) | ST-105 | body JSON parsed; numeric version order |
| `getTask`, `listTasks`, `pageTasks`, `taskCounts`, `insertTasks` (`createTaskRepo`) | ST-106 | `taskCounts` zero-filled for all 10 states; `insertTasks` atomic |
| `listTaskDeps`, `insertTaskDeps` (`createTaskDepRepo`) | ST-107 | numeric order by task n; atomic insert |
| `getAccount`, `listAccounts`, `pageAccounts`, `insertAccount`, `updateAccount`, `deleteAccount` (`createAccountRepo`) | ST-108 | utilization CHECK; unique label; delete blocked by foreign key |
| `getProfile`, `listProfiles`, `pageProfiles`, `insertProfile`, `updateProfile`, `deleteProfile` (`createProfileRepo`) | ST-109 | `roles` JSON array |
| `getSession`, `listSessions`, `pageSessions`, `insertSession` (`createSessionRepo`) | ST-110 | filters run, task, states, role; ended-needs-outcome CHECK |
| `listSessionsForScheduling`, `sessionsUsed` (`createSessionStatsRepo`) | ST-111 | `sessionsUsed` rule from scheduler-spec section 6 and engine-spec section 12 (builder and qa, not spawn_failed) |
| `insertCheckResult`, `listChecks`, `pageChecks` (`createCheckResultRepo`) | ST-112 | run-level checks with task_id NULL |
| `insertFinding`, `listFindings`, `pageFindings` (`createFindingRepo`) | ST-113 | |
| `insertEvent`, `listEventsAfter`, `newestEventId` (`createEventRepo`) | ST-114 | payload JSON; ids never reused; events immutable (triggers) |
| `parseSettingValue` (validation of each setting key, from `config.schema.json` bounds) | ST-115 | internal helper |
| `SETTING_DEFAULTS` (equal to `config.defaults.json`) | ST-116 | test cross-checks the JSON file |
| `getSettings`, `upsertSetting` (`createSettingRepo`) | ST-117 | defaults merged under stored values; invalid stored value ignored; invalid write rejected |
| `getRepoPolicy`, `upsertRepoPolicy` (`createRepoPolicyRepo`) | ST-118 | boolean and JSON conversion |
| `getIdempotency`, `insertIdempotency`, `deleteIdempotencyBefore` (`createIdempotencyRepo`) | ST-119 | cutoff is strictly below |
| `Reads` methods overall (32) and `Tx` write methods overall (21 plus `afterCommit`) | ST-104..ST-119 and ST-120 | each method has exactly one owner card; ST-120 checks the full lists by name |
| Migration file itself (`packages/store/migrations/001_init.sql`) | none (seeded by `foundation/seed.mjs`) | no card edits it |
| Retention purge of old idempotency rows by age, log retention | partial | only the query `deleteIdempotencyBefore` is built here; the caller is in engine |
