# Scheduler spec (pure functions in `packages/core/src/scheduler/`)

All functions are pure: no I/O, no `Date.now`, no `Math.random`. Time is the `now` argument (epoch ms). Types come from `foundation/types.ts` (`core/src/types.ts`), ports (`Rng`) from `ports.ts` and enum values from `enums.ts`. One exported function per file, file name = function name in kebab-case. Outputs are deterministic; every list is sorted as stated.

Constants: `WINDOW_MS = 18_000_000` (5 hours), `SHARED_FILES = ['package.json','pnpm-lock.yaml','package-lock.json','yarn.lock']` (exported from `overlap-check.ts`).

## Tick order

The tick algorithm (including limit-wait expiry, auto-resume, planner dispatch, jobs, budget pause and completion) is defined only in `engine-spec.md` section 6; it is authoritative. This file defines the pure functions the tick calls (`readyTasks`, `pickProfile`, `budgetCheck`, `extendDeadlines`, `overlapCheck`, graph functions, `countSessionsInWindow`, `generateId`).

## 1. Graph functions (`GraphNode = { n: number; deps: number[] }`)

```ts
export function detectCycles(nodes: ReadonlyArray<GraphNode>): number[][];
export function unknownDeps(nodes: ReadonlyArray<GraphNode>): Array<{ n: number; dep: number }>;
export function topoWaves(nodes: ReadonlyArray<GraphNode>): { ok: true; waves: number[][] } | { ok: false; cycles: number[][] };
```

Rules.
1. `detectCycles` finds strongly connected components (Tarjan). It returns every component with more than one node, plus every node that lists itself in `deps`. Each cycle is sorted ascending; the list is sorted by first element. Dependencies naming a task that is not in `nodes` are ignored.
2. `unknownDeps` returns `{n, dep}` for each dep not present as a node `n`, sorted by `n` then `dep`.
3. `topoWaves` returns `{ok:false, cycles}` (the `detectCycles` result) when any cycle exists. Otherwise wave k holds the nodes whose in-graph deps are all in waves before k; each wave sorted ascending; unknown deps ignored; empty input gives `waves: []`.

Examples (inputs written as `n:[deps]`).
| Call | Output |
| --- | --- |
| `detectCycles` 1:[] 2:[1] 3:[2] | `[]` |
| `detectCycles` 1:[3] 2:[1] 3:[2] 4:[] | `[[1,2,3]]` |
| `detectCycles` 1:[1] 2:[] 3:[4] 4:[3] | `[[1],[3,4]]` |
| `detectCycles` 1:[9] | `[]` |
| `unknownDeps` 1:[9] 2:[1,7] | `[{"n":1,"dep":9},{"n":2,"dep":7}]` |
| `topoWaves` 1:[] 2:[1] 3:[1] 4:[2,3] 5:[] | `{"ok":true,"waves":[[1,5],[2,3],[4]]}` |
| `topoWaves` (empty) | `{"ok":true,"waves":[]}` |
| `topoWaves` 1:[2] 2:[1] 3:[] | `{"ok":false,"cycles":[[1,2]]}` |
| `topoWaves` 2:[9] 1:[] | `{"ok":true,"waves":[[1,2]]}` |

## 2. readyTasks

```ts
export function readyTasks(input: ReadyInput): ReadyOutput;
```
`ReadyInput = { tasks: ReadyInputTask[]; deps: TaskDep[]; sessions: Array<{task_id; state}>; now }`. `ReadyOutput = { promote: TaskId[]; dispatch: DispatchItem[] }`.

Rules.
1. A dependency is satisfied when the depended-on task exists in `tasks` and its state is `merged` or `skipped`. A missing task is unsatisfied.
2. `promote`: tasks with `state = 'blocked'` and `run_state = 'running'` whose every dependency is satisfied (a task with no dependency rows qualifies).
3. `dispatch`: tasks with `run_state = 'running'` and (`wait_until === null` or `wait_until <= now`) and either `state = 'ready'` (role `builder`) or `state = 'qa'` with no session in `sessions` whose `task_id` equals the task and state is `starting` or `running` (role `qa`).
4. Both lists are sorted by `run_created_at` ascending, then `run_id` ascending (string compare), then `n` ascending. A task newly promoted is not in `dispatch` in the same call.
5. Tasks of runs that are not `running` appear in neither list.

Examples (run `r-4kx9m2`, `now = 5000`, tasks written `n:state`).
| Input | Output |
| --- | --- |
| 1:merged 2:blocked 3:blocked 4:ready; deps 2->1, 3->1, 3->2 | `{"promote":["r-4kx9m2.t2"],"dispatch":[{"task_id":"r-4kx9m2.t4","role":"builder"}]}` |
| 1:skipped 2:blocked; deps 2->1 | `{"promote":["r-4kx9m2.t2"],"dispatch":[]}` |
| 1:ready(wait_until 9000) 2:qa 3:qa(live running session) 4:ready | `{"promote":[],"dispatch":[{"task_id":"r-4kx9m2.t2","role":"qa"},{"task_id":"r-4kx9m2.t4","role":"builder"}]}` |
| `now = 9000`; 1:ready(wait_until 9000) 2:blocked; deps 2->1 | `{"promote":[],"dispatch":[{"task_id":"r-4kx9m2.t1","role":"builder"}]}` |
| run_state paused; 1:ready 2:blocked | `{"promote":[],"dispatch":[]}` |
| 2:blocked with dep 2->1 and task 1 absent | `{"promote":[],"dispatch":[]}` |
| run r-aaaaaa (created 2000) t1:ready; run r-4kx9m2 (created 1000) t2:ready and t1:ready | `dispatch` order: `r-4kx9m2.t1`, `r-4kx9m2.t2`, `r-aaaaaa.t1` (all builder) |

## 3. overlapCheck

```ts
export function globsOverlap(a: string, b: string): boolean;   // uses picomatch with { dot: true }
export function overlapCheck(input: { tasks: OverlapTask[] }): OverlapConflict[];
```
`OverlapTask = { n; deps: number[]; allow: string[]; owns_shared: string[] }`.

`globsOverlap(a, b)` rules, in order (symmetric):
1. `a === b` -> true.
2. A glob character is any of `* ? [ ] { } ( ) !`. A string with none is a literal path.
3. Both literal -> false.
4. One literal `L`, one pattern `P` -> `picomatch(P, {dot:true})(L)`.
5. Both patterns: the static prefix is the leading `/`-separated segments without glob characters. If the two static prefixes differ at any index up to the shorter length -> false.
6. Both final segments match `^\*\.[A-Za-z0-9]+$` with different extensions -> false.
7. Otherwise true (conservative: may report a false overlap, never misses one).

`overlapCheck` rules.
1. Task `a` and `b` are related when one reaches the other through `deps` transitively. Unrelated pairs (a.n < b.n) are compared: the first overlapping pair of globs (iterating `a.allow` outer, `b.allow` inner) yields `{kind:'overlap', tasks:[a.n,b.n], globs:[ga,gb]}`.
2. For each task (n ascending) and each `SHARED_FILES` entry in listed order: if some `allow` glob overlaps the file and the file is not in `owns_shared`, emit `{kind:'shared_unowned', tasks:[n], globs:[thatGlob, file]}` (first such glob).
3. For each shared file listed in `owns_shared` of two or more tasks, emit `{kind:'shared_multi_owner', tasks:[ns ascending], globs:[file]}`.
4. Output order: all `overlap`, then `shared_unowned`, then `shared_multi_owner`, each in the generation order above. Empty result means the plan is acceptable.

Examples.
| Call (`task n: allow / owns_shared`, deps) | Output |
| --- | --- |
| `globsOverlap('src/**','src/a/b.ts')` | `true` |
| `globsOverlap('src/a/**','src/b/**')` | `false` |
| `globsOverlap('src/**/*.ts','src/**/*.md')` | `false` |
| `globsOverlap('src/**/*.ts','src/a/**')` | `true` |
| `globsOverlap('src/*.ts','lib/*.ts')` / `('a.ts','b.ts')` | `false` / `false` |
| 1: `src/api/**`; 2: `src/api/routes/**`; 3: `src/web/**`; no deps | `[{"kind":"overlap","tasks":[1,2],"globs":["src/api/**","src/api/routes/**"]}]` |
| 1: `src/api/**`; 2 deps [1]: `src/api/routes/**`; 3 deps [2]: `src/api/x.ts` | `[]` (1 and 3 related transitively) |
| 1: `package.json`,`src/a/**` owns `package.json`; 2: `package.json`; 3: `lib/**` owns `package.json`; no deps | `[{"kind":"overlap","tasks":[1,2],"globs":["package.json","package.json"]},{"kind":"shared_unowned","tasks":[2],"globs":["package.json","package.json"]},{"kind":"shared_multi_owner","tasks":[1,3],"globs":["package.json"]}]` |
| 1: `src/**/*.ts`; 2: `src/**/*.md`; 3: `**`; no deps | overlaps `[1,3]` (`src/**/*.ts`,`**`) and `[2,3]` (`src/**/*.md`,`**`), then `shared_unowned` for task 3 with files `package.json`, `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock` in that order (globs `["**", file]`) |
| empty tasks | `[]` |

## 4. Session count in a window

```ts
export function countSessionsInWindow(input: WindowCountInput): number;
```
Count sessions whose `profile_id` is in `profile_ids`, whose `exit_reason !== 'spawn_failed'`, and whose `started_at > now - window_ms` (strictly greater). Running sessions count.

Examples (`now = 1800000000000`, `window_ms = 18000000`).
| Sessions (profile, started_at) | profile_ids | Output |
| --- | --- | --- |
| (a, now-18000000) (a, now-17999999) (c, now) (b, now) | a, c | `2` |
| (a, now-1000, exit_reason spawn_failed) | a | `0` |
| none | a | `0` |
| (a, now+5) (future clock skew) | a | `1` |

## 5. pickProfile

```ts
export function pickProfile(input: PickInput): PickResult;
// PickResult = { ok: true; profile_id } | { ok: false; reason: TaskWaitReason; until: EpochMs | null }
```
`input.profiles` lists all profiles (any state) so account membership can be resolved; `input.sessions` is all sessions (any state) with `profile_id`, `state`, `started_at`, `exit_reason`. Uses only the values passed in (stored account fields); no I/O.

Stages (a stage that empties the candidate list returns immediately):
1. Eligible: `profile.state = 'active'`, `role` in `profile.roles`, `profile.model` not in `disallowed_models`, account exists with `state = 'connected'`. Empty -> `{ok:false, reason:'waiting_profile', until:null}`.
2. Only when `role = 'qa'`: remove the profile whose id equals `builder_profile_id`. Empty -> `waiting_qa`, `until:null`.
3. Park accounts. An account is parked when any condition below holds; each holding condition yields an "until" (a null until means unknown) and the account's until is the maximum of its conditions (null if any is null):
   - `limit_until !== null && limit_until > now` -> until = `limit_until`.
   - `five_hour_utilization !== null && five_hour_utilization >= park_threshold` and (`five_hour_resets_at === null` or `five_hour_resets_at > now`) -> until = `five_hour_resets_at` (the snapshot is stale once its window reset, so it is then ignored).
   - `rate_status === 'rejected'` and, taking `e` = the smaller non-null of `five_hour_resets_at` and `seven_day_resets_at` (null if both null), `e === null || e > now` -> until = `e`.
   - `max_sessions_per_5h !== null` and `countSessionsInWindow` over all profiles of the account >= cap -> until = (the `(count - cap)`-th oldest start time in the window, zero-based) + `window_ms`.
   If every candidate's account is parked -> `{ok:false, reason:'waiting_quota', until: min of the non-null untils, or null if none}`.
4. Slots: running = sessions of that profile with state `starting` or `running`. Keep profiles with running < `max_parallel`. Empty -> `waiting_slot`, `until:null`.
5. Choose the profile with the fewest running sessions; tie -> smaller `profile.id` (plain string comparison).

`allowed_warning` never parks. The caller must append a synthetic `running` session for the chosen profile before the next pick in the same tick.

Examples (`now = 1800000000000`; accounts `a_aaaaaa` (A1), `a_bbbbbb` (A2); profiles `pf_aaaaaa` haiku builder+qa on A1, `pf_bbbbbb` haiku builder+qa on A2, `pf_cccccc` sonnet builder on A1; all connected/active, `max_parallel` 1, `park_threshold` 0.9, `window_ms` 18000000; H = 3600000).
| # | Input | Output |
| --- | --- | --- |
| 1 | builder; profiles [pf_bbbbbb, pf_aaaaaa]; no sessions | `{"ok":true,"profile_id":"pf_aaaaaa"}` (tie by id) |
| 2 | builder; pf_aaaaaa has 1 running session | `{"ok":true,"profile_id":"pf_bbbbbb"}` |
| 3a | qa, builder_profile_id pf_aaaaaa; profiles [pf_aaaaaa] | `{"ok":false,"reason":"waiting_qa","until":null}` |
| 3b | same, profiles [pf_aaaaaa, pf_bbbbbb] | `{"ok":true,"profile_id":"pf_bbbbbb"}` |
| 4a | builder; profile pf_cccccc only; disallowed_models ['sonnet'] | `{"ok":false,"reason":"waiting_profile","until":null}` |
| 4b | role planner; only pf_aaaaaa (no planner role) | `{"ok":false,"reason":"waiting_profile","until":null}` |
| 5a | A1 five_hour_utilization 0.92, resets now+2H; A2 0.5 | `{"ok":true,"profile_id":"pf_bbbbbb"}` |
| 5b | only pf_aaaaaa; A1 utilization exactly 0.9, resets now+2H | `{"ok":false,"reason":"waiting_quota","until":1800007200000}` |
| 5c | only pf_aaaaaa; A1 utilization 0.95, five_hour_resets_at now-1 (stale) | `{"ok":true,"profile_id":"pf_aaaaaa"}` |
| 6a | only pf_aaaaaa; rate_status rejected, five_hour_resets_at now+1H, seven_day_resets_at now+48H | `{"ok":false,"reason":"waiting_quota","until":1800003600000}` |
| 6b | same but five_hour_resets_at now-5 | `{"ok":true,"profile_id":"pf_aaaaaa"}` (stale snapshot) |
| 6c | only pf_aaaaaa; rate_status allowed_warning, utilization 0.89 | `{"ok":true,"profile_id":"pf_aaaaaa"}` |
| 7 | only pf_aaaaaa; limit_until now+30 min | `{"ok":false,"reason":"waiting_quota","until":1800001800000}` |
| 8a | profiles [pf_aaaaaa, pf_cccccc]; A1 max_sessions_per_5h 2; sessions: pf_aaaaaa at now-4H, pf_cccccc at now-2H, pf_aaaaaa at now-6H | `{"ok":false,"reason":"waiting_quota","until":1800003600000}` (count 2; oldest in window now-4H plus 5H) |
| 8b | only pf_aaaaaa; cap 2; sessions at now-4H, now-2H with exit_reason spawn_failed, now-6H | `{"ok":true,"profile_id":"pf_aaaaaa"}` (count 1) |
| 9 | only pf_aaaaaa; 1 running session | `{"ok":false,"reason":"waiting_slot","until":null}` |
| 10 | only pf_aaaaaa; A1 state disconnected | `{"ok":false,"reason":"waiting_profile","until":null}` |
| 11 | A1 limit_until now+2H, A2 limit_until now+1H | `{"ok":false,"reason":"waiting_quota","until":1800003600000}` |

## 6. Budget

```ts
export function computeBudget(taskCount: number, base?: number, perTask?: number): number; // base default 10, perTask default 3
export function budgetCheck(input: BudgetInput): BudgetResult;
```
`computeBudget = base + perTask * taskCount`. `budgetCheck`: `used` = sessions with role `builder` or `qa` and `exit_reason !== 'spawn_failed'` (the caller passes only the run's sessions). If `session_budget === null` -> `{allowed:true, used, remaining:null}`. Else `remaining = max(0, session_budget - used)` and `allowed = used < session_budget`.

Examples.
| Call | Output |
| --- | --- |
| `computeBudget(5)` | `25` |
| `computeBudget(0)` | `10` |
| `computeBudget(4, 2, 5)` | `22` |
| budget 25; sessions builder, qa, planner, builder(spawn_failed) | `{"allowed":true,"used":2,"remaining":23}` |
| budget 2; sessions builder, qa, builder | `{"allowed":false,"used":3,"remaining":0}` |
| budget null; one builder | `{"allowed":true,"used":1,"remaining":null}` |

## 7. Deadline extension on tick gap

```ts
export function extendDeadlines(input: ExtendInput): ExtendResult;
```
`gap_ms = last_tick_ms === null ? 0 : max(0, now_ms - last_tick_ms)` where both are wall-clock `Clock.now()` values (the wall clock advances while the machine sleeps; deadlines live in `Clock.mono()` units and are only shifted). `extended = gap_ms > threshold_ms` (strictly greater; default threshold 15000). When extended every `deadline_mono` increases by `gap_ms`; otherwise unchanged. Order of `deadlines` is preserved.

Examples (deadlines s_aaaaaaaa:100000, s_bbbbbbbb:250000; threshold 15000).
| last_tick_ms, now_ms | Output |
| --- | --- |
| 1000, 2000 | `{"gap_ms":1000,"extended":false,...}` deadlines 100000, 250000 |
| 1000, 16000 | `{"gap_ms":15000,"extended":false,...}` unchanged (not strictly greater) |
| 1000, 61000 | `{"gap_ms":60000,"extended":true,...}` deadlines 160000, 310000 |
| null, 61000 | `{"gap_ms":0,"extended":false,...}` unchanged |
| 61000, 1000 (clock set back) | `{"gap_ms":0,"extended":false,...}` unchanged |

## 8. Id generation (uses injected `Rng`)

```ts
export function generateId(prefix: string, length: number, rng: Rng): string;
```
Result is `prefix` followed by `length` characters, each `ID_ALPHABET[rng.nextInt(32)]`. Run id: `generateId('r-', 6, rng)`; session id: `generateId('s_', 8, rng)`; account id `generateId('a_', 6, rng)`; profile id `generateId('pf_', 6, rng)`. Task id is `` `${runId}.t${n}` `` and plan id `` `${runId}.v${version}` `` (no randomness). Callers retry on a primary-key collision with the next random value, up to 5 times.

Examples (Rng returns the sequence 0,1,2,3,4,5,31,10,11,12 cyclically).
| Call | Output |
| --- | --- |
| `generateId('r-', 6, rng)` | `"r-012345"` |
| next `generateId('s_', 8, rng)` | `"s_zabc0123"` |
