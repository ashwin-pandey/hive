// Row builders for API tests. All timestamps are epoch ms. NOW is 2026-12-13T09:15:30.000Z.
export const NOW = 1797153330000;

export const makeRun = (o: Record<string, unknown> = {}): any => ({
  id: 'r-4kx9m2', repo: 'solarsquare/itt-api', base_branch: 'main', run_branch: 'orch/r-4kx9m2/run', goal: 'Add pagination',
  project_kind: 'existing', state: 'planning', pause_reason: null, ticket: 'ITT-412', preset: 'strict', session_budget: null,
  fast_test: null, fix_rounds: 0, pr_url: null, guidance: null, created_at: NOW - 600000, updated_at: NOW - 600000,
  approved_at: null, finished_at: null, ...o,
});

export const makeContract = (): any => ({
  scope: { allow: ['src/a/**'], deny: [] }, protected: ['package.json'], creates: [], allow_empty: false,
  checks: [{ id: 'unit', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }],
});

export const makeTask = (o: Record<string, unknown> = {}): any => ({
  id: 'r-4kx9m2.t1', run_id: 'r-4kx9m2', n: 1, title: 'Task 1', phase: 'Backend', description: 'Do it',
  contract_json: JSON.stringify(makeContract()), state: 'ready', wait_reason: null, wait_until: null, needs_reason: null,
  attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, last_failure: null, guidance: null,
  branch: null, base_sha: null, merged_sha: null, created_at: NOW - 500000, updated_at: NOW - 500000, ...o,
});

export const makeSession = (o: Record<string, unknown> = {}): any => ({
  id: 's_k3m9q2xa', run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', profile_id: 'pf_7bq2zc', role: 'builder', state: 'running',
  outcome: null, exit_reason: null, result_status: null, verdict: null, attempt: 0, pid: 4242, provider_session_id: null,
  model_used: 'sonnet', log_path: '/home/.orch/logs/r-4kx9m2/s_k3m9q2xa.jsonl', started_at: NOW - 100000, ended_at: null,
  tokens_in: 10, tokens_out: 5, ...o,
});

export const makeAccount = (o: Record<string, unknown> = {}): any => ({
  id: 'a_4kx9m2', provider: 'claude_code', label: 'work', config_dir: '/home/.orch/accounts/a_4kx9m2/claude', state: 'connected',
  max_sessions_per_5h: null, limit_until: null, five_hour_utilization: null, five_hour_resets_at: null, seven_day_utilization: null,
  seven_day_resets_at: null, rate_status: null, rate_updated_at: null, created_at: NOW - 900000, ...o,
});

export const makeProfile = (o: Record<string, unknown> = {}): any => ({
  id: 'pf_7bq2zc', account_id: 'a_4kx9m2', label: 'planner-build', model: 'sonnet', roles: ['planner', 'builder'], max_parallel: 1,
  state: 'active', created_at: NOW - 800000, ...o,
});

export const makePlanBody = (): any => ({
  tasks: [
    { n: 1, title: 'First', phase: 'Backend', description: 'Do the first thing', deps: [], owns_shared: [], contract: makeContract() },
    { n: 2, title: 'Second', phase: 'Backend', description: 'Do the second thing', deps: [1], owns_shared: [],
      contract: { ...makeContract(), scope: { allow: ['src/b/**'], deny: [] } } },
  ],
});

export const makePlan = (o: Record<string, unknown> = {}): any => ({
  id: 'r-4kx9m2.v1', run_id: 'r-4kx9m2', version: 1, body: makePlanBody(), created_at: NOW - 300000, approved_at: null, ...o,
});

export const makeEvent = (o: Record<string, unknown> = {}): any => ({
  id: 1, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: NOW, kind: 'run.state_changed',
  payload: { from: 'planning', to: 'awaiting_approval', event: 'plan_ready', pause_reason: null }, ...o,
});
