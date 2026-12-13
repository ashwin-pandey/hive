# Console spec (`apps/web`: React, Vite, TypeScript)

Allowed packages: `react`, `react-dom`, dev: `vite`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `openapi-typescript` (see `dependencies.md`). No router library, no state library, no CSS framework. API types come from `openapi.json` (generated `api-types.ts`). Same-origin: the page is served by the API on the same host and port, so the `orch_token` cookie is sent automatically; every `fetch` uses `credentials: 'same-origin'`. v1 cuts: no swimlane, no Branches tab, no Memory tab (memory notes appear in the task pane), no model badges. No polling anywhere: state changes only through the event stream, user actions and the refetch queue below.

## 1. Design tokens (`src/styles/tokens.css`, CSS custom properties on `:root`)

| Token | Value | Use |
| --- | --- | --- |
| `--ink` | `#0E0D0B` | text, primary buttons background |
| `--paper` | `#FBFAF7` | page background; button text on ink |
| `--surface` | `#FFFFFF` | cards |
| `--border` | `#ECEAE2` | 1px borders, dividers |
| `--blue` | `#2A66F2` | links, focus ring (2px), running and building |
| `--sun` | `#FFC11F` | paused, waiting, limit banner background |
| `--rust` | `#D9522B` | needs_you, failed, errors, destructive buttons |
| `--leaf` | `#2BA84A` | merged, done, pass |
| `--muted` | `#6B6A64` | secondary text (contrast 5.2:1 on paper) |
| `--radius-card` | `14px` | cards, panels, banners |
| `--radius-control` | `8px` | inputs, buttons, badges |
| `--font-sans` | `'Noto Sans', system-ui, sans-serif` | all text |
| `--font-mono` | `'Geist Mono', ui-monospace, monospace` | ids, branches, logs, JSON editor |

Fonts load from Google Fonts `<link>` in `index.html` (Noto Sans 400/500/700, Geist Mono 400). Base font 14px/1.5. Spacing scale 4, 8, 12, 16, 24, 32 px. Cards: `background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); padding: 16px`. Primary button: ink background, paper text, radius 8, height 36. Secondary: surface, ink text, border. Destructive: rust text and border. Buttons disabled: opacity 0.4, `cursor: not-allowed`. Focus: `outline: 2px solid var(--blue); outline-offset: 2px`.

Status badge (`<StatusBadge tone label>`): inline-flex, radius 8, 1px border in the tone colour, background tone colour at 14% (`color-mix(in srgb, <tone> 14%, white)`), text always `--ink` (never the tone colour as text), 8px dot in the tone colour before the label.

| Value | Tone | Label text |
| --- | --- | --- |
| run `planning` | blue | Planning |
| run `awaiting_approval` | sun | Awaiting approval |
| run `running`, task `building`, `checking`, `qa`, `merging` | blue | Running / Building / Checking / In QA / Merging |
| run `paused` | sun | Paused |
| run `finishing` | blue | Finishing |
| run `done`, task `merged` | leaf | Done / Merged |
| run `failed`, task `needs_you` | rust | Failed / Needs you |
| run `cancelled`, task `cancelled`, `skipped` | muted | Cancelled / Skipped |
| task `blocked` | muted | Blocked |
| task `ready` | muted | Ready |

Wait chip (task with `wait_reason`, shown next to the state badge, sun tone): `limit` "Waiting for usage limit reset"; `waiting_slot` "Waiting for a free slot"; `waiting_quota` "Waiting for quota"; `waiting_qa` "Waiting for QA"; `waiting_profile` "Waiting for a profile"; `merge_conflict` "Merge conflict, rebuilding". Needs-you reason text: `attempts_exhausted` "Out of attempts"; `infra_exhausted` "Out of retries after infrastructure errors"; `conflicts_exhausted` "Could not resolve merge conflicts"; `blocked` "The agent reported it is blocked"; `needs_input` "The agent needs your input"; `permission_blocked` "A needed action was blocked by the Strict preset".

Logo: `<img data-testid="brand-logo" src="/solarsquare-logo.svg" alt="SolarSquare" height="24">` in the header (file copied from the SolarSquare design system into `apps/web/public/`).

Accessibility baseline: real `<button>`, `<a>`, `<label for>`; every input labelled; banners are `role="status"` (errors `role="alert"`); focus visible; colour is never the only signal (badges carry text); table rows selectable by a real `<button>` in the first cell; modal confirm uses `<dialog>` with focus trapped by the browser.

## 2. Routes (own tiny router in `src/router.ts`: `history.pushState`, `popstate`, `useRoute()`)

| Path | Screen | testid | Notes |
| --- | --- | --- | --- |
| `/` | redirect | none | `history.replaceState` to `/runs` |
| `/runs` | RunsListScreen | `screen-runs` | optional `?state=<RunState>` |
| `/runs/:runId` | RunDetailScreen | `screen-run` | optional `?task=<TaskId>&phase=<slug>`; `:runId` matches `^r-[0-9a-hjkmnp-tv-z]{6}$` |
| `/runs/:runId/plan` | PlanReviewScreen | `screen-plan` | |
| `/settings/accounts` | AccountsScreen | `screen-accounts` | |
| anything else | NotFoundScreen | `screen-not-found` | link `not-found-home` to `/runs` |

Links use `<a href>` with a click handler that calls `navigate(path)` (no full reload). `phase` slug = label lowercased, runs of non-alphanumerics replaced by `-`, trimmed; empty label uses slug `other`; `all` means no filter. A run in `planning` or `awaiting_approval` opened at `/runs/:runId` shows the banner `banner-awaiting-plan` with a link to the plan page.

## 3. State shape (`src/state/types.ts`) and actions

```ts
type Conn = 'idle' | 'loading' | 'live' | 'reconnecting' | 'offline';
interface AppState {
  conn: Conn;
  lastEventId: number;                       // 0 before the first snapshot
  ring: EventRow[];                          // last 1000 applied events, ascending id
  runs: Record<string, Run>;                 // API Run view
  runOrder: string[];                        // RunId, created_at desc
  runsTotal: number;
  tasks: Record<string, Task>;               // API Task view (contract parsed, deps TaskId[])
  tasksLoaded: Record<string, true>;         // by RunId: full task list fetched
  sessions: Record<string, Session>;
  checks: Record<string, CheckResult[]>;     // by TaskId, id ascending; key present = loaded
  findings: Record<string, Finding[]>;       // by TaskId; key present = loaded
  memory: Record<string, MemoryNote[]>;      // by RunId, seq ascending; key present = loaded
  plans: Record<string, PlanDetail>;         // by RunId
  accounts: Record<string, Account>;
  profiles: Record<string, Profile>;
  settings: Settings | null;
  github: GithubStatus | null;
  notices: Array<{ id: number; text: string; run_id: string | null }>;   // last 20, from `error` events
  pending: Array<PendingFetch>;              // refetch queue, deduped, drained by the effect runner
  lastTickGap: { gap_ms: number; ts: string } | null;
}
type PendingFetch =
  | { kind: 'run'; id: string } | { kind: 'task'; id: string } | { kind: 'session'; id: string }
  | { kind: 'plan'; id: string } | { kind: 'checks'; id: string } | { kind: 'findings'; id: string }
  | { kind: 'accounts' } | { kind: 'profiles'; id: string /* AccountId */ };
type Action =
  | { type: 'reset' }                                          // returns the initial state
  | { type: 'conn'; conn: Conn }
  | { type: 'snapshot'; patch: Partial<Pick<AppState, 'runs'|'runOrder'|'runsTotal'|'tasks'|'tasksLoaded'|'sessions'|'checks'|'findings'|'memory'|'plans'|'accounts'|'profiles'|'settings'|'github'>>; startedAtEventId: number }
  | { type: 'event'; event: EventRow }
  | { type: 'pending_done'; key: PendingFetch };
```

`reduce(state, action)` is a pure function in `src/state/reducer.ts` (no `Date.now`, no `fetch`). The effect runner (`src/state/effects.ts`) drains `state.pending`: for each entry it calls the matching GET, dispatches `snapshot` with the result and `startedAtEventId = state.lastEventId` captured when the request started, then dispatches `pending_done`. Entries are deduped: pushing a key that is already in `pending` is a no-op (compare `kind` and `id`). The runner debounces 300 ms and runs at most 4 requests at once.

Fetch mapping: `run` -> `getRun`; `task` -> `getTask`; `session` -> `getSession` (tail_lines 200); `plan` -> `getPlan`; `checks` -> `listTaskChecks` (limit 200); `findings` -> `listTaskFindings` (limit 200); `accounts` -> `listAccounts` (limit 200); `profiles` -> `listProfiles` (limit 200).

Helper `msToIso(ms) = new Date(ms).toISOString()`. `terminalRun = done | failed | cancelled`.

## 4. Event reducer rules

Principles: (a) every rule SETS absolute values from the payload (never increments), so replaying an event over a newer snapshot is harmless; (b) unknown entity: enqueue a refetch instead of inventing fields; (c) an event whose entity is not loaded and not needed on screen is ignored except for advancing `lastEventId`.

Action `event`: if `event.id <= state.lastEventId` return `state` unchanged (same object, dedupe). Otherwise: push to `ring` (drop oldest beyond 1000), set `lastEventId = event.id`, then apply the rule for `event.kind`. `ts` below is `event.ts` (already ISO). `run` = `state.runs[event.run_id]`, `task` = `state.tasks[event.task_id]`.

| kind | Rule |
| --- | --- |
| `run.created` | If `runs[run_id]` is absent, insert a stub `Run`: `id`, `repo`, `base_branch`, `goal`, `ticket` from payload; `run_branch = 'orch/'+id+'/run'`; `project_kind 'existing'`; `state 'planning'`; `pause_reason null`; `preset 'strict'`; `session_budget null`; `fast_test null`; `fix_rounds 0`; `pr_url null`; `created_at = updated_at = ts`; `approved_at null`; `finished_at null`; `task_counts` all 0; `sessions_used 0`. Prepend its id to `runOrder` and `runsTotal += 1`. Enqueue `{run}`. |
| `run.state_changed` | Run unknown: enqueue `{run}`. Else set `state = to`, `pause_reason`, `updated_at = ts`; if `to` is terminal set `finished_at = ts`; if `from == 'awaiting_approval'` and `to == 'running'` set `approved_at = ts`; enqueue `{run}` when `to` is `running` (budget and fast_test), `done` (pr_url) or `paused`. |
| `plan.saved` | Enqueue `{plan: run_id}`; if `plans[run_id]` exists mark nothing else (the fetch replaces it). Set `run.updated_at = ts`. |
| `plan.approved` | If `plans[run_id]` and its `plan.version == payload.version` set `plan.approved_at = ts`. Set `run.session_budget = payload.session_budget`. |
| `task.state_changed` | Task unknown: enqueue `{run: run_id}` and `{task: task_id}` and stop. Else set `state = to`, `attempt`, `infra_attempt`, `conflict_rounds`, `format_retries`, `updated_at = ts`; if `to` is not `ready` and not `qa` set `wait_reason = null` and `wait_until = null`; set `needs_reason = payload.needs_reason` (null unless `to` is `needs_you`); if `to` is `needs_you` or `merged` enqueue `{task}` (last_failure, merged_sha). Recompute `run.task_counts` from `tasks` when `tasksLoaded[run_id]`, else enqueue `{run}`. |
| `task.wait_changed` | Task unknown: enqueue `{task}`. Else `wait_reason = payload.wait_reason`, `wait_until = payload.wait_until === null ? null : msToIso(payload.wait_until)`. |
| `session.state_changed` | If `payload.from === null` or the session is unknown: set `sessions[session_id]` to a stub `Session` `{id: session_id, run_id, task_id, profile_id: payload.profile_id, role: payload.role, state: payload.to, outcome: null, exit_reason: null, result_status: null, verdict: null, attempt: 0, pid: null, provider_session_id: null, model_used: null, log_path: null, started_at: ts, ended_at: null, tokens_in: 0, tokens_out: 0}` (no refetch is needed to render a row), enqueue `{session: session_id}` and `{run: run_id}` (new session counts toward `sessions_used`). Else set `state = to`, `outcome`, `exit_reason`; when `to` is `ended` or `closed` and `ended_at` is null set `ended_at = ts`. |
| `check.recorded` | If `checks[task_id]` is loaded enqueue `{checks: task_id}`, else ignore. |
| `qa.verdict` | If `sessions[session_id]` exists set `verdict = payload.verdict`. If `findings[task_id]` is loaded and `payload.finding_count > 0` enqueue `{findings: task_id}`. |
| `finding.recorded` | If `findings[task_id]` is loaded: if no finding has `id == payload.finding_id`, append `{id: finding_id, run_id, task_id, session_id, severity, file, line, reason, created_at: ts}`; keep id ascending. |
| `merge.result` | Task exists and `result != 'ok'`: set `last_failure = payload.message`. Task exists and `result == 'ok'`: set `merged_sha = payload.merged_sha`. |
| `memory.note_added` | If `memory[run_id]` is loaded and no note has this `seq`: append `{seq, session_id, task_id, text, created_at: ts}`, keep seq ascending, keep the last 200. |
| `limit.hit` | `accounts[account_id]` exists: `limit_until = msToIso(resets_at)`, `rate_status = 'rejected'`, `rate_updated_at = ts`. Unknown account: enqueue `{accounts}`. |
| `usage.updated` | Account exists: set `five_hour_utilization`, `seven_day_utilization`, `rate_status`, `rate_updated_at = ts`; and when `rate_status != 'rejected'` and `limit_until` is not null and `Date.parse(limit_until) <= Date.parse(ts)` set `limit_until = null`. Unknown: enqueue `{accounts}`. |
| `budget.exhausted` | Run exists: `session_budget = payload.session_budget`, `sessions_used = payload.used`. |
| `tick.gap` | `lastTickGap = {gap_ms, ts}`. Nothing else. |
| `setting.changed` | If `settings` is loaded: `settings[payload.key] = payload.value`. |
| `account.changed` | `deleted`: remove the account and every profile with that `account_id`. Otherwise enqueue `{accounts}` and `{profiles: account_id}`. |
| `profile.changed` | `deleted`: remove `profiles[profile_id]`. Otherwise enqueue `{profiles: account_id}`. |
| `error` | Prepend `{id: event.id, text: payload.message, run_id: event.run_id}` to `notices`, keep 20. |

Golden example (test in `reducer.test.ts`): start from `web-fixtures/running.json` state with `lastEventId 40`; apply `{id:41, run_id:'r-4kx9m2', task_id:'r-4kx9m2.t2', session_id:null, ts:'2026-12-13T09:21:00.000Z', kind:'task.state_changed', payload:{from:'building',to:'checking',event:'build_done',attempt:1,infra_attempt:0,conflict_rounds:0,format_retries:0,needs_reason:null}}`. Expect `tasks['r-4kx9m2.t2'].state == 'checking'`, `lastEventId == 41`, `runs['r-4kx9m2'].task_counts` = `{merged:1, checking:1, blocked:2, others 0}` (tasks are loaded), `pending` empty. Applying the same event again returns the identical state object. Apply `{id:42, ..., kind:'limit.hit', payload:{account_id:'a_4kx9m2', resets_at:1797120000000}}`: expect `accounts['a_4kx9m2'].limit_until == '2026-12-13T00:00:00.000Z'` computed by `msToIso`.

## 5. Snapshot plus replay load algorithm (`src/state/connect.ts`)

Boot and recovery:
1. Dispatch `reset`, then `conn = 'loading'`.
2. `GET /v1/events?limit=1` -> `newest_id` = N. Record `startedAtEventId = N`.
3. In parallel fetch: `listRuns` (limit 50, offset 0, plus the `state` filter from the URL), `listAccounts` (limit 200), `getSettings`, `getGithubStatus`; then `listProfiles` per account. Dispatch one `snapshot` action with `startedAtEventId = N`; the reducer for `snapshot` merges the patch into state, then sets `lastEventId = N` if it is lower, then re-applies (events rules, without the dedupe check) every `ring` event with `id > startedAtEventId`.
4. Open `new EventSource('/v1/events/stream?after=' + lastEventId)`; on `open` dispatch `conn = 'live'`. Every named event kind in `EventKind` gets a listener (`es.addEventListener(kind, ...)`) that parses `data` and dispatches `event`. Dedupe is by `id` in the reducer.
5. Screen entry loads (run detail: `getRun`, `listTasks` limit 200, `listSessions` limit 200, `listMemoryNotes` limit 200; task pane: checks, findings, and the selected session; plan: `getPlan`) dispatch `snapshot` with `startedAtEventId = state.lastEventId` captured BEFORE the request starts, so events that arrive while the request is in flight are re-applied on top of the response (this prevents a lost update).
6. `es.addEventListener('error', handler)`: if `e.data` is present and parses to an object with `code === 'replay_too_large'`: call `es.close()` and go to step 1 (full reload; the new stream starts at the new newest id). If `e.data` is absent (a transport error): dispatch `conn = 'reconnecting'`; the browser reconnects itself after 3000 ms sending `Last-Event-ID`; when `es.readyState === EventSource.CLOSED` (a 401 or 403 answer) dispatch `conn = 'offline'`.
7. No `setInterval` fetching, no polling. The only timers are the 1 s clock hook for countdown text and the effect-runner debounce.

## 6. Shared components

| Component | Props | testid |
| --- | --- | --- |
| `AppShell` | `children` | `app-shell` |
| `Header` | `conn: Conn`, `github: GithubStatus | null` | `app-header`; children `brand-logo`, `nav-runs`, `nav-accounts`, `conn-status` (text Live, Connecting, Reconnecting or Offline), `gh-status` (text `GitHub ready` or `GitHub not signed in`) |
| `StatusBadge` | `tone`, `label` | `status-badge` (caller adds its own testid on a wrapper) |
| `Banner` | `tone: 'sun' | 'rust' | 'blue'`, `children`, `testid` | the given testid |
| `Notices` | `notices` | `notices`; each `notice-<id>` with dismiss `notice-dismiss-<id>` (local dismissal) |
| `LoadingBlock` | `testid` | given |
| `ErrorBlock` | `problem: Problem | Error`, `onRetry`, `testid` | given; retry button `<testid>-retry`; text is `problem.detail` |
| `EmptyBlock` | `text`, `testid` | given |
| `ConfirmDialog` | `open`, `title`, `body`, `confirmLabel`, `onConfirm`, `onCancel`, `testid` | given; buttons `<testid>-confirm`, `<testid>-cancel` |

Screen banners (rendered in `<div data-testid="banner-region" aria-live="polite">` under the header):
- `banner-gh` (rust, role alert): when `github && !github.ok`: "GitHub CLI is not signed in. Run `gh auth login` in a terminal, then reload."
- `banner-limit` (sun): shown when any account with state `connected` has `limit_until` in the future (clock hook), or the open run has `pause_reason 'limit'`. Text: "Usage limit reached on {account label}. Resets at {local time HH:mm}." On the run detail with `pause_reason 'limit'` it contains button `banner-limit-resume` (calls `resumeRun`), disabled while any limited account is still before its `limit_until`.
- `banner-needs-you` (rust): on run detail when `task_counts.needs_you > 0`: "{n} task(s) need you." with link `banner-needs-you-link` that navigates to `?task=<first needs_you task id by n>`. On the runs list each row with `needs_you > 0` shows chip `run-needs-you-<runId>`.
- `banner-budget` (sun): run `paused` with `pause_reason 'budget'`: "Session budget used ({sessions_used} of {session_budget}). Resume adds 10 sessions." with `banner-budget-resume`.
- `banner-final-check` (sun): `pause_reason 'final_check_failed'`: "Final checks failed after 2 fix rounds. Resume to run them again." with `banner-final-check-resume`.
- `banner-awaiting-plan` (blue): run in `planning` ("The planner is working on a plan.") or `awaiting_approval` ("A plan is ready for your review.") with link `banner-awaiting-plan-link` to `/runs/:id/plan`.

## 7. Screens

Every screen has three data states: loading (`LoadingBlock`, shown until its first snapshot lands), error (`ErrorBlock` with retry that re-runs the screen load), empty (`EmptyBlock`).

### RunsListScreen (`screen-runs`)

| Component | Props | testid and behaviour |
| --- | --- | --- |
| `StartRunForm` | `accounts`, `profiles`, `github`, `onCreated(run)` | `start-run-form`. Fields: `start-run-repo` (text, label "Repository (owner/name)", pattern `^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`), `start-run-base` (default `main`), `start-run-goal` (textarea, required), `start-run-ticket` (text). On repo blur and valid pattern call `getRepoPolicy`; when `require_ticket` is true show `start-run-ticket-required` ("A ticket is required for this repository") and make the field required. Submit `start-run-submit` ("Start run"). The `Idempotency-Key` is `crypto.randomUUID()` created when the form mounts and after each success, and is REUSED on retry after an error. On 201 navigate to `/runs/:id` (the run is in `planning`, the detail page shows `banner-awaiting-plan`). Errors show in `start-run-error` (role alert) using `problem.detail`; `ticket_required` also focuses the ticket field. Disabled with hint `start-run-disabled-hint` when `github.ok` is false, when there is no connected account ("Add an account first", link to `/settings/accounts`), or while submitting. |
| `RunsFilter` | `value`, `onChange` | `runs-filter-state` (select: All plus the `RunState` values; sets `?state=`) |
| `RunsTable` | `runs: Run[]`, `onOpen` | `runs-table`; row `run-row-<id>` with cells: goal as link `run-link-<id>`, repo, state `run-state-<id>` (badge), progress `run-progress-<id>` ("{merged} of {sum of task_counts} tasks"; "No tasks yet" when the sum is 0), ticket, updated (relative time), needs-you chip `run-needs-you-<id>` |
| load more | | `runs-load-more` when `runsTotal > runOrder.length`; fetches the next page (offset = loaded count) |

States: `runs-loading`; `runs-error` (retry `runs-error-retry`); `runs-empty` ("No runs yet. Start one above."). Sort: `runOrder`.

### RunDetailScreen (`screen-run`)

| Component | Props | testid and behaviour |
| --- | --- | --- |
| `RunHeader` | `run`, `onPause`, `onResume`, `onCancel` | `run-header`; `run-goal`, `run-repo`, `run-branch` (mono), `run-ticket`, `run-state` (badge, with pause reason text `run-pause-reason` when paused), `run-budget` ("{sessions_used} of {session_budget} sessions", "No budget yet" when null), `run-pr-link` (when `pr_url`), buttons `run-pause` (state `running`), `run-resume` (state `paused`), `run-cancel` (any non-terminal state; opens `ConfirmDialog` testid `confirm-cancel-run`), `run-plan-link` (states planning, awaiting_approval). Each action shows an inline error in `run-action-error` on failure (409 `conflict_state`: "The run changed state; refreshed."). |
| banners | | see section 6 |
| `PhaseTabs` | `phases: Array<{slug,label,count}>`, `active`, `onSelect` | `phase-tabs` (role tablist); `phase-tab-all`, `phase-tab-<slug>` (label with count). Phases = distinct task `phase` values in ascending order of the smallest `n` having them; tasks with empty phase are in the tab `other` (label "Other"), shown only when such tasks exist. |
| `TaskTable` | `tasks: Task[]`, `selectedId`, `onSelect` | `task-table`; row `task-row-<taskId>` (selected: `aria-selected="true"`) with `task-select-<taskId>` button holding the title; cells `n`, phase, state `task-state-<id>`, wait chip `task-wait-<id>`, attempts `task-attempt-<id>` ("{attempt} of 3 attempts"), deps ("after t1, t2"). Selecting sets `?task=`. |
| `TaskPane` | `task`, `run`, `sessions`, `checks`, `findings`, `notes` | `task-pane` (card right of or below the table). Parts below. |

`TaskPane` parts: `task-pane-title` ("t{n} {title}"), `task-pane-state` badge, `task-pane-needs-reason` (the needs-you reason text), `task-pane-last-failure` (mono, pre-wrap; shown when `last_failure`), `task-pane-description`, action buttons `task-retry` (only when `state == 'needs_you'`; calls `retryTask`; on 409 `budget_exhausted` shows `task-action-error` "Run budget used up. Resume the run first.") and `task-skip` (states blocked, ready, building, checking, qa, needs_you; opens `ConfirmDialog` `confirm-skip-task`). Sections:
- `ChecksList` (`task-checks`): rows `check-<id>` showing label, `check-status-<id>` badge (pass leaf, fail and error rust, timeout sun, skipped muted), duration, attempt; expand button `check-toggle-<id>` reveals `check-output-<id>` (mono, `output_tail`). Loading `task-checks-loading`, empty `task-checks-empty` ("No checks yet."), error `task-checks-error`.
- `FindingsList` (`task-findings`): rows `finding-<id>` with severity badge (high rust, medium sun, low and info muted), `file:line`, reason; empty `task-findings-empty` ("No findings.").
- `SessionLog` (`task-session-log`): select `task-session-select` of the task's sessions (label "{role} attempt {attempt}, {state}"), `session-log-tail` (mono `<pre>`, last 200 lines from `getSession`), `session-log-refresh` button. A new `session.state_changed` for the selected session enqueues a refetch. Empty `task-session-empty` ("No session yet.").
- `MemoryNotes` (`task-memory`): heading "Run memory (untrusted notes from earlier sessions)"; rows `memory-note-<seq>` (text, short session id, mono); notes of this task first, then the rest; empty `task-memory-empty` ("No notes yet.").
When no task is selected: `task-pane-empty` ("Select a task to see its checks and log.").

States: `run-loading`; `run-error` (retry `run-error-retry`); a 404 shows `run-not-found` with link back to `/runs`; `task-table-empty` ("No tasks yet. Approve the plan to create them.") when the run has no tasks.

### PlanReviewScreen (`screen-plan`)

| Component | Props | testid and behaviour |
| --- | --- | --- |
| `PlanHeader` | `run`, `detail: PlanDetail` | `plan-header` with `plan-goal`, `plan-version-select` (select of `versions`; choosing a non-latest version loads it read-only via `getPlan?version=`) |
| `PlanTaskList` | `body: PlanBody` | `plan-tasks`; rows `plan-task-<n>`: "t{n} {title}", phase, deps, scope allow globs (mono) |
| `PlanEditor` | `value`, `readOnly`, `errors`, `onChange` | `plan-editor` (mono textarea with the pretty-printed `body` JSON, 2 spaces). Parse errors show `plan-parse-error`. Server `plan_invalid` `fields` show as list `plan-errors` (`field: message`). Read-only (with note `plan-readonly`) when the run is not `awaiting_approval` or the displayed version is not the latest. |
| save | | `plan-save` ("Save edit"): enabled only when the editor JSON parses and differs from the loaded body. Calls `putPlan` with `If-Match` = the loaded `etag`; success replaces the detail and clears dirty. 412 shows `plan-conflict` ("The plan changed. Reload to see the latest.") with `plan-conflict-reload` (refetches). |
| `ReviseBox` | `disabled`, `onSubmit` | `plan-revise-input` (textarea, label "Ask the planner to change the plan"), `plan-revise-submit`. Calls `revisePlan`; on 202 the screen shows `plan-planning`. Disabled when the editor is dirty. |
| approve | | `plan-approve` ("Approve and start"): calls `approvePlan` with `If-Match` = loaded `etag`; disabled when dirty (`plan-dirty-hint`: "Save or discard your edit first"), when the run is not `awaiting_approval`, or while submitting. Success navigates to `/runs/:id`. 409 `run_not_approvable`, 422 `plan_invalid`, `profile_missing_role`, `disallowed_model` are shown in `plan-approve-error` using `problem.detail` (and `fields`). |
| planning | | `plan-planning` ("The planner is working..."): shown while `run.state == 'planning'`; it disappears when a `run.state_changed` to `awaiting_approval` arrives, which also triggers `plan.saved` refetch. |

States: `plan-loading`, `plan-error` (retry `plan-error-retry`); run not found `plan-not-found`; a run that is no longer reviewable (running or later) shows the read-only editor and link `plan-run-link`.

### AccountsScreen (`screen-accounts`)

| Component | Props | testid and behaviour |
| --- | --- | --- |
| `AccountsList` | `accounts`, `profiles` | `accounts-list`; per account card `account-row-<id>`: `account-label-<id>`, provider, state badge, `account-usage-<id>` ("5-hour window {round(util*100)}%"; "Usage unknown" when null; a bar `account-usage-bar-<id>` coloured leaf below 70%, sun 70 to 89%, rust from 90%), `account-limit-<id>` chip when `limit_until` is in the future ("Limit until HH:mm"), `account-toggle-<id>` (patch state between `connected` and `disabled`), `account-delete-<id>` (`ConfirmDialog` `confirm-delete-account`; 409 shows `account-error-<id>` "Remove its profiles first") |
| `AccountForm` | `onCreated` | `account-form`: `account-label` (required), `account-provider` (select `claude_code`, `fake`), `account-max-sessions` (optional integer >= 1), `account-submit`; error `account-form-error`. After create show `account-login-hint` ("Run `CLAUDE_CONFIG_DIR=<config_dir> claude` once and log in") with the new `config_dir` in mono. |
| `ProfilesList` | `accountId`, `profiles` | `profiles-<accountId>`; row `profile-row-<id>`: label, model (plain text, no badge), roles, max parallel, `profile-toggle-<id>`, `profile-delete-<id>` |
| `ProfileForm` | `accountId`, `settings` | `profile-form-<accountId>`: `profile-label`, `profile-model` (select of `sonnet`, `haiku`, `opus`; options listed in `settings.disallowed_models` are `disabled`), role checkboxes `profile-role-planner`, `profile-role-builder`, `profile-role-qa`, `profile-max-parallel` (default 1), `profile-submit`; error `profile-form-error` (shows `disallowed_model`, `validation_failed` detail) |
| `RoleCoverage` | `profiles` | `roles-coverage`: green text "Planner, builder and QA are covered" or list of missing roles; also warns "QA needs a profile different from the builder profile" when every qa profile is also the only builder profile (a profile with both roles is the only profile covering builder) |
| `SettingsPanel` | `settings` | `settings-panel`: `setting-global-max-parallel` (integer 1..32, saves on blur via `putSettings`), `setting-pause-on-limit` (checkbox, saves on change) |

States: `accounts-loading`, `accounts-error` (retry `accounts-error-retry`), `accounts-empty` ("No accounts yet. Add one to start a run.").

## 8. Tests the web package must contain

- `reducer.test.ts`: one test per row of section 4 plus dedupe identity, the golden example, snapshot merge with ring replay (`startedAtEventId` lower than ring ids), and `reset`.
- `connect.test.ts`: fake `EventSource`; boot order (events, snapshots, stream with `after=N`); `replay_too_large` closes and restarts; transport error sets `reconnecting`; `readyState` CLOSED sets `offline`.
- One render test per screen using `web-fixtures/*.json` served by a fake `fetch` keyed on `method + path` (each fixture entry has `path`, `status`, `body`): empty, running, needs_you, limit banner, plan review; assert the testids named in this spec.
- Fixture files: `empty.json`, `running.json`, `needs-you.json`, `limit-banner.json`, `plan-review.json` in `foundation/web-fixtures/` (format `{name, description, responses:[{operationId,status,path,body,headers?}]}`, bodies validated against `openapi.json` by `validate-api.mjs`).
