-- Orchestrator v1 SQLite schema. Generated from schema.tpl.sql + enums.json. Timestamps: epoch milliseconds (INTEGER).
-- Apply once on an empty database (migration 0001). Applying twice fails by design (CREATE TABLE without IF NOT EXISTS).
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE schema_version (
  version    INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

-- Queries served (index names in brackets):
--  list runs by state, newest first ............ [run_state_idx]
--  tick: tasks of a run by state ............... [task_run_state_idx]
--  tick: dependencies of a task / dependents ... task_dep PK (task_id, depends_on), [task_dep_depends_on_idx]
--  live sessions (state in starting,running) ... [session_state_idx]
--  sessions of a task / of a run ............... [session_task_idx], [session_run_idx]
--  5-hour session count per profile ............ [session_profile_started_idx]
--  SSE feed: events of a run after id N ........ [event_run_idx]; per task [event_task_idx]
--  check results / findings of a task .......... [check_result_task_idx], [finding_task_idx]
--  idempotency cleanup by age .................. [idempotency_created_idx]
--  profiles of an account ...................... [profile_account_idx]

CREATE TABLE repo_policy (
  repo           TEXT PRIMARY KEY,                       -- 'owner/name'
  require_ticket INTEGER NOT NULL DEFAULT 0 CHECK (require_ticket IN (0,1)),
  test_argv      TEXT CHECK (test_argv IS NULL OR (json_valid(test_argv) AND json_type(test_argv) = 'array')),
  updated_at     INTEGER NOT NULL
);

CREATE TABLE run (
  id             TEXT PRIMARY KEY CHECK (id GLOB 'r-[0-9a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z]'),
  repo           TEXT NOT NULL,
  base_branch    TEXT NOT NULL,
  run_branch     TEXT NOT NULL,
  goal           TEXT NOT NULL,
  project_kind   TEXT NOT NULL DEFAULT 'existing' CHECK (project_kind IN ('existing')),
  state          TEXT NOT NULL CHECK (state IN ('planning', 'awaiting_approval', 'running', 'paused', 'finishing', 'done', 'failed', 'cancelled')),
  pause_reason   TEXT CHECK (pause_reason IS NULL OR pause_reason IN ('user', 'budget', 'limit', 'final_check_failed')),
  ticket         TEXT,
  preset         TEXT NOT NULL DEFAULT 'strict' CHECK (preset IN ('strict', 'standard')),
  session_budget INTEGER CHECK (session_budget IS NULL OR session_budget >= 0),
  fast_test      TEXT CHECK (fast_test IS NULL OR (json_valid(fast_test) AND json_type(fast_test) = 'array')),
  fix_rounds     INTEGER NOT NULL DEFAULT 0 CHECK (fix_rounds >= 0),
  pr_url         TEXT,
  guidance       TEXT,                                   -- owner guidance for the next planner or plan_revise prompt (set by plan rejection, cleared when a plan candidate is accepted)
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  approved_at    INTEGER,
  finished_at    INTEGER,
  CHECK (run_branch = 'orch/' || id || '/run'),
  CHECK ((state = 'paused') = (pause_reason IS NOT NULL))
);
CREATE INDEX run_state_idx ON run (state, created_at DESC);

CREATE TABLE plan (
  id          TEXT PRIMARY KEY,                           -- '<runId>.v<version>'
  run_id      TEXT NOT NULL REFERENCES run (id),
  version     INTEGER NOT NULL CHECK (version >= 1),
  body        TEXT NOT NULL CHECK (json_valid(body)),     -- PlanBody JSON
  created_at  INTEGER NOT NULL,
  approved_at INTEGER,
  UNIQUE (run_id, version)
);

CREATE TABLE task (
  id              TEXT PRIMARY KEY,                       -- '<runId>.t<n>'
  run_id          TEXT NOT NULL REFERENCES run (id),
  n               INTEGER NOT NULL CHECK (n >= 1),
  title           TEXT NOT NULL,
  phase           TEXT NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  contract_json   TEXT NOT NULL CHECK (json_valid(contract_json)),
  state           TEXT NOT NULL CHECK (state IN ('blocked', 'ready', 'building', 'checking', 'qa', 'merging', 'merged', 'needs_you', 'skipped', 'cancelled')),
  wait_reason     TEXT CHECK (wait_reason IS NULL OR wait_reason IN ('limit', 'waiting_slot', 'waiting_quota', 'waiting_qa', 'waiting_profile', 'merge_conflict')),
  wait_until      INTEGER,
  needs_reason    TEXT CHECK (needs_reason IS NULL OR needs_reason IN ('attempts_exhausted', 'infra_exhausted', 'conflicts_exhausted', 'blocked', 'needs_input', 'permission_blocked')),
  attempt         INTEGER NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  infra_attempt   INTEGER NOT NULL DEFAULT 0 CHECK (infra_attempt >= 0),
  conflict_rounds INTEGER NOT NULL DEFAULT 0 CHECK (conflict_rounds >= 0),
  format_retries  INTEGER NOT NULL DEFAULT 0 CHECK (format_retries >= 0),
  last_failure    TEXT,
  guidance        TEXT,                                   -- owner guidance for the next builder prompt (set by task retry, cleared when that prompt is rendered)
  branch          TEXT,
  base_sha        TEXT,
  merged_sha      TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  UNIQUE (run_id, n),
  CHECK (id = run_id || '.t' || n),
  CHECK (wait_reason IS NULL OR state IN ('ready','qa')),
  CHECK ((state = 'needs_you') = (needs_reason IS NOT NULL))
);
CREATE INDEX task_run_state_idx ON task (run_id, state);

CREATE TABLE task_dep (
  task_id    TEXT NOT NULL REFERENCES task (id),
  depends_on TEXT NOT NULL REFERENCES task (id),
  PRIMARY KEY (task_id, depends_on),
  CHECK (task_id <> depends_on)
);
CREATE INDEX task_dep_depends_on_idx ON task_dep (depends_on);

CREATE TABLE account (
  id                     TEXT PRIMARY KEY CHECK (id GLOB 'a_*'),
  provider               TEXT NOT NULL CHECK (provider IN ('claude_code', 'antigravity', 'codex', 'fake')),
  label                  TEXT NOT NULL UNIQUE,
  config_dir             TEXT NOT NULL,
  command                TEXT,
  state                  TEXT NOT NULL CHECK (state IN ('connected', 'disconnected', 'disabled')),
  max_sessions_per_5h    INTEGER CHECK (max_sessions_per_5h IS NULL OR max_sessions_per_5h >= 1),
  limit_until            INTEGER,
  five_hour_utilization  REAL CHECK (five_hour_utilization IS NULL OR (five_hour_utilization >= 0 AND five_hour_utilization <= 1)),
  five_hour_resets_at    INTEGER,
  seven_day_utilization  REAL CHECK (seven_day_utilization IS NULL OR (seven_day_utilization >= 0 AND seven_day_utilization <= 1)),
  seven_day_resets_at    INTEGER,
  rate_status            TEXT CHECK (rate_status IS NULL OR rate_status IN ('allowed', 'allowed_warning', 'rejected')),
  rate_updated_at        INTEGER,
  created_at             INTEGER NOT NULL
);

CREATE TABLE profile (
  id           TEXT PRIMARY KEY CHECK (id GLOB 'pf_*'),
  account_id   TEXT NOT NULL REFERENCES account (id),
  label        TEXT NOT NULL,
  model        TEXT NOT NULL CHECK (length(model) BETWEEN 1 AND 80),
  roles        TEXT NOT NULL CHECK (json_valid(roles) AND json_type(roles) = 'array' AND json_array_length(roles) >= 1),
  max_parallel INTEGER NOT NULL DEFAULT 1 CHECK (max_parallel >= 1),
  state        TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'disabled')),
  created_at   INTEGER NOT NULL,
  UNIQUE (account_id, label)
);
CREATE INDEX profile_account_idx ON profile (account_id);

CREATE TABLE session (
  id                  TEXT PRIMARY KEY CHECK (id GLOB 's_*'),
  run_id              TEXT NOT NULL REFERENCES run (id),
  task_id             TEXT REFERENCES task (id),          -- NULL for planner sessions
  profile_id          TEXT NOT NULL REFERENCES profile (id),
  role                TEXT NOT NULL CHECK (role IN ('planner', 'builder', 'qa')),
  state               TEXT NOT NULL CHECK (state IN ('starting', 'running', 'ended', 'closed')),
  outcome             TEXT CHECK (outcome IS NULL OR outcome IN ('done', 'incomplete', 'failed', 'limit_hit', 'crashed', 'permission_blocked')),
  exit_reason         TEXT CHECK (exit_reason IS NULL OR exit_reason IN ('exited', 'timeout', 'signal', 'spawn_failed', 'reaped', 'killed_cancel', 'killed_skip', 'killed_run_cancel')),
  result_status       TEXT CHECK (result_status IS NULL OR result_status IN ('done', 'blocked', 'needs_input')),
  verdict             TEXT CHECK (verdict IS NULL OR verdict IN ('pass', 'fail')),
  attempt             INTEGER NOT NULL DEFAULT 0,
  pid                 INTEGER,
  provider_session_id TEXT,
  model_used          TEXT,
  log_path            TEXT,
  started_at          INTEGER NOT NULL,
  ended_at            INTEGER,
  tokens_in           INTEGER NOT NULL DEFAULT 0,
  tokens_out          INTEGER NOT NULL DEFAULT 0,
  CHECK ((role = 'planner') = (task_id IS NULL)),
  CHECK ((state IN ('ended','closed')) = (outcome IS NOT NULL)),
  CHECK ((state IN ('ended','closed')) = (ended_at IS NOT NULL))
);
CREATE INDEX session_task_idx ON session (task_id);
CREATE INDEX session_run_idx ON session (run_id);
CREATE INDEX session_state_idx ON session (state);
CREATE INDEX session_profile_started_idx ON session (profile_id, started_at);

CREATE TABLE check_result (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id      TEXT NOT NULL REFERENCES run (id),
  task_id     TEXT REFERENCES task (id),                  -- NULL for run-level final checks
  session_id  TEXT REFERENCES session (id),
  attempt     INTEGER NOT NULL DEFAULT 0,
  kind        TEXT NOT NULL CHECK (kind IN ('scope', 'protected', 'empty_diff', 'contract', 'fast_test', 'final')),
  check_id    TEXT NOT NULL,
  label       TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('pass', 'fail', 'error', 'timeout', 'skipped')),
  exit_code   INTEGER,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  output_tail TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL
);
CREATE INDEX check_result_task_idx ON check_result (task_id, id);

CREATE TABLE finding (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id     TEXT NOT NULL REFERENCES run (id),
  task_id    TEXT NOT NULL REFERENCES task (id),
  session_id TEXT NOT NULL REFERENCES session (id),
  severity   TEXT NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high')),
  file       TEXT,
  line       INTEGER,
  reason     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX finding_task_idx ON finding (task_id, id);

CREATE TABLE event (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id     TEXT REFERENCES run (id),
  task_id    TEXT REFERENCES task (id),
  session_id TEXT REFERENCES session (id),
  ts         INTEGER NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('run.created', 'run.state_changed', 'plan.saved', 'plan.approved', 'task.state_changed', 'task.wait_changed', 'session.state_changed', 'check.recorded', 'qa.verdict', 'finding.recorded', 'merge.result', 'memory.note_added', 'limit.hit', 'usage.updated', 'budget.exhausted', 'tick.gap', 'setting.changed', 'account.changed', 'profile.changed', 'error')),
  payload    TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(payload))
);
CREATE INDEX event_run_idx ON event (run_id, id);
CREATE INDEX event_task_idx ON event (task_id, id);
CREATE TRIGGER event_no_delete BEFORE DELETE ON event BEGIN SELECT RAISE(ABORT, 'event rows are never deleted'); END;
CREATE TRIGGER event_no_update BEFORE UPDATE ON event BEGIN SELECT RAISE(ABORT, 'event rows are immutable'); END;

CREATE TABLE setting (
  key        TEXT PRIMARY KEY CHECK (key IN ('disallowed_models', 'global_max_parallel', 'pause_run_on_limit', 'run_budget_base', 'run_budget_per_task', 'park_threshold', 'memory_last_n', 'retention_days', 'fast_test', 'git_user_name', 'git_user_email')),
  value      TEXT NOT NULL CHECK (json_valid(value)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE idempotency (
  key             TEXT PRIMARY KEY,
  request_hash    TEXT NOT NULL,
  run_id          TEXT REFERENCES run (id),
  response_status INTEGER NOT NULL,
  response_body   TEXT NOT NULL,
  created_at      INTEGER NOT NULL
);
CREATE INDEX idempotency_created_idx ON idempotency (created_at);

INSERT INTO schema_version (version, applied_at) VALUES (1, 0);
