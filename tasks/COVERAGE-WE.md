# Coverage: apps/web (WE-001 to WE-063)

Source: `foundation/web-spec.md` (sections 1 to 8) and `foundation/COMPONENTS.md` (web). Card model is haiku except WE-013, 015, 017, 022, 023, 024, 026, 028 (sonnet: reducer, effect runner, SSE connect).

## COMPONENTS.md exports

| Export | Cards |
| --- | --- |
| API client | WE-004 (types, event kinds), WE-005 (ApiError, requester), WE-006 (runs and plan), WE-007 (tasks, sessions, memory), WE-008 (events, github, accounts, profiles, settings, repo policy), WE-009 (combined Api, ApiProvider) |
| SSE connection and replay (`connect.ts`) | WE-028, WE-029 |
| Event reducer | WE-013 to WE-024 |
| Screens and components named in web-spec | WE-036 to WE-062 |
| Entry files (index.html, main.tsx, logo) | WE-063 |

## Section 1: design tokens and badges

| Item | Cards |
| --- | --- |
| Token table, fonts, spacing, cards, buttons, focus, disabled | WE-001 |
| Fonts via Google Fonts link in index.html | WE-063 |
| StatusBadge (dot, tint, ink text) | WE-036 (component), WE-001 (css) |
| Run and task badge tone and label table | WE-032 |
| Wait chip text (6 reasons) | WE-033 |
| Needs-you reason text (6 reasons) | WE-033 |
| Check status and finding severity badges | WE-033, WE-034 |
| Logo `brand-logo` | WE-039 (header), WE-063 (svg placeholder) |
| Accessibility baseline (real buttons, labels, role status/alert, `<dialog>`) | WE-036, WE-037, WE-038, each form card |

## Section 2: routes

| Item | Cards |
| --- | --- |
| `matchRoute`, `navigate`, `useRoute`, redirect `/` | WE-003 |
| `Link` without reload | WE-003 |
| Phase slug | WE-002 |
| Screen per route, not found | WE-062, WE-044, WE-050, WE-054, WE-059, WE-060 |
| `banner-awaiting-plan` on detail | WE-040, WE-050 |

## Section 3: state shape and actions

| Item | Cards |
| --- | --- |
| `AppState`, `Conn`, `PendingFetch`, `Action` | WE-010 |
| `initialState` | WE-010 |
| `msToIso`, `terminalRun` | WE-011 |
| Deduped refetch queue (`enqueue`) | WE-011 |
| `reduce` (reset, conn, event, snapshot, pending_done) | WE-024 |
| Effect runner: 300 ms debounce, 4 at once, snapshot with captured `startedAtEventId`, `pending_done` | WE-026 |
| Fetch mapping (run, task, session, plan, checks, findings, accounts, profiles) | WE-025 |
| Store provider and `useStore` | WE-027 |

## Section 4: reducer rules (one row per event kind)

| Kind | Card |
| --- | --- |
| dedupe by id, ring of 1000, lastEventId | WE-012 (ring), WE-024 |
| `run.created` | WE-013 |
| `run.state_changed` | WE-013 |
| `plan.saved` | WE-014 |
| `plan.approved` | WE-014 |
| `task.state_changed` (counts recomputed) | WE-015 (WE-012 for counts) |
| `task.wait_changed` | WE-016 |
| `session.state_changed` | WE-017 |
| `check.recorded` | WE-018 |
| `qa.verdict` | WE-018 |
| `finding.recorded` | WE-018 |
| `merge.result` | WE-016 |
| `memory.note_added` | WE-019 |
| `limit.hit` | WE-020 |
| `usage.updated` | WE-020 |
| `budget.exhausted` | WE-014 |
| `tick.gap` | WE-019 |
| `setting.changed` | WE-021 |
| `account.changed` | WE-021 |
| `profile.changed` | WE-021 |
| `error` | WE-019 |
| Dispatcher over all 20 kinds | WE-022 |
| Golden example (task checking, limit.hit, identity on repeat) | WE-024 |
| Snapshot merge with ring replay | WE-023 (and WE-024 test) |

## Section 5: snapshot plus replay (`connect.ts`)

| Step | Card |
| --- | --- |
| 1 reset then loading | WE-028 |
| 2 `GET /v1/events?limit=1` for newest id | WE-028 |
| 3 parallel snapshots (runs with state filter, accounts, settings, github, profiles per account), one snapshot action | WE-028 |
| 4 EventSource `after=` lastEventId, `open` is live, listener per kind | WE-028 |
| 5 screen-entry loads capture `lastEventId` before the request | WE-030, used by WE-044, WE-050, WE-054, WE-059 |
| 6 `replay_too_large` restarts; transport error reconnecting; CLOSED offline | WE-028 |
| 7 no polling; only the 1 s clock and the debounce timer | WE-031, WE-026 |
| Hook that runs the connection | WE-029 |

## Section 6: shared components and banners

| Item | Cards |
| --- | --- |
| AppShell, Header (`nav-*`, `conn-status`, `gh-status`) | WE-039 |
| StatusBadge, Banner | WE-036 |
| Notices | WE-038 |
| LoadingBlock, ErrorBlock, EmptyBlock | WE-037 |
| ConfirmDialog | WE-038 |
| `banner-region` | WE-061 |
| `banner-gh` | WE-040 |
| `banner-limit` and `banner-limit-resume` | WE-040 (component), WE-050 (resume wiring) |
| `banner-needs-you` and link, runs-list chip `run-needs-you-<id>` | WE-041, WE-042 |
| `banner-budget`, `banner-budget-resume` | WE-041 |
| `banner-final-check`, `banner-final-check-resume` | WE-041 |
| `banner-awaiting-plan`, link | WE-040 |

## Section 7: screens

| Component | Card |
| --- | --- |
| RunsListScreen | WE-044 |
| StartRunForm (policy lookup, Idempotency-Key reuse, disabled hints) | WE-043 |
| RunsFilter, RunsTable | WE-042 |
| `runs-load-more`, `runs-loading`, `runs-error`, `runs-empty` | WE-044 |
| RunDetailScreen (`run-loading`, `run-error`, `run-not-found`, `task-table-empty`) | WE-050 |
| RunHeader (`run-*`, `confirm-cancel-run`, `run-action-error`) | WE-045 |
| PhaseTabs | WE-046 (helper: WE-035) |
| TaskTable | WE-046 (helpers: WE-035, WE-033) |
| TaskPane, `task-retry`, `task-skip`, `confirm-skip-task`, `task-action-error` | WE-049 |
| ChecksList, FindingsList | WE-047 |
| SessionLog | WE-048 |
| MemoryNotes | WE-048 |
| PlanReviewScreen | WE-054 |
| PlanHeader, PlanTaskList | WE-051 |
| PlanEditor, ReviseBox, save and approve buttons, conflict, errors | WE-052 |
| Editor text, parse, dirty (`usePlanEditor`) | WE-053 |
| AccountsScreen | WE-059 |
| AccountsList, per-account card (usage bar, limit chip, toggle, delete) | WE-057 |
| ProfilesList, ProfileForm | WE-056 |
| AccountForm (`account-login-hint`) | WE-058 |
| RoleCoverage | WE-055 |
| SettingsPanel | WE-058 |
| NotFoundScreen | WE-060 |
| App root | WE-062 |

## Section 8: tests the web package must contain

| Item | Cards |
| --- | --- |
| `reducer.test.ts` equivalents (one test per rule row, dedupe, golden, snapshot replay, reset) | WE-013 to WE-024 (rule tests per row, `state/reducer.test.ts`, `state/apply-snapshot.test.ts`) |
| `connect.test.ts` (fake EventSource, boot order, replay_too_large, reconnecting, offline) | WE-028 |
| Render test per screen from the five fixtures (empty, running, needs-you, limit-banner, plan-review) | WE-044 (empty, running, needs-you), WE-050 (running, needs-you, limit-banner, plan-review), WE-054 (plan-review), WE-059 (running, empty), WE-062 (all routes) |
| Fixture files | foundation (read through `tests/apps/web/test/helpers`) |

## Not covered or deliberately simplified

- The real SolarSquare logo file is not in the plan folder (no seed-map entry); WE-063 writes a placeholder SVG at the same path (see FIX-REQUESTS.md).
- No cards for `vite.config.ts`, `package.json` or the tsconfig: they belong to F-013 and F-016.
- `account-login-hint` quoting and `Notices` appearance are tested for text content only, not for layout.
