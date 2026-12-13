# Exit spec (`packages/exit`, plus two helpers in `packages/core`)

Binding for the exit checker: scope, protected and empty-diff checks, the contract runner, the QA gate and the two JSON schemas. Decisions B6, B7 (fast test), C (M6, M10) and the Haiku-buildability notes in `review-sonnet.md` section 3 are implemented here. Types: `ExitContract`, `ContractCheck`, `ScopeRule`, `CheckExpect`, `QaVerdict`, `FindingInput`, `CheckResult`, `Exec`, `ExecResult` from `foundation/types.ts`; enums from `foundation/enums.ts`. Schemas: `foundation/schemas/contract.schema.json`, `foundation/schemas/verdict.schema.json` (mini-jsonschema subset, examples in `schemas/examples/`). Validate with `node foundation/validate-exit.mjs`.

## 0. Files and exports

| File | Export |
| --- | --- |
| `core/src/combine-output.ts` | `combineOutput(stdout: string, stderr: string, markers: string[]): string` |
| `core/src/tail-output.ts` | `tailOutput(text: string, maxLines = 200, maxBytes = 65536): string` |
| `exit/src/check-result-input.ts` | `type CheckResultInput` |
| `exit/src/scope-check.ts` | `scopeCheck` |
| `exit/src/protected-check.ts` | `protectedCheck` |
| `exit/src/empty-diff-check.ts` | `emptyDiffCheck` |
| `exit/src/qa-scope-check.ts` | `qaScopeCheck` |
| `exit/src/classify-qa.ts` | `classifyQa` |
| `exit/src/normalize-contract.ts` | `normalizeContract(raw: unknown): ExitContract` (throws `ContractError` listing schema errors) |
| `exit/src/normalize-verdict.ts` | `normalizeVerdict(raw: unknown): QaVerdict` |
| `exit/src/validate-contract-semantics.ts` | `validateContractSemantics(contract, ctx): string[]` |
| `exit/src/run-contract.ts` | `createRunContract(deps): (taskId, contract) => Promise<CheckResultInput[]>` |
| `core/src/compile-globs.ts` | `compileGlobs(globs: string[]): (path: string) => boolean` (also used by `policy`) |
| `exit/src/create-exit-ops.ts` | `createExitOps(deps: ExitOpsDeps): ExitOps` |

```ts
export type CheckResultInput = Pick<CheckResult, 'kind' | 'check_id' | 'label' | 'status' | 'exit_code' | 'duration_ms' | 'output_tail'>;
// The engine adds run_id, task_id, session_id, attempt, created_at when inserting into check_result (schema.sql).
export interface ExitOpsDeps {
  exec: Exec; worktreePath(taskId: TaskId): string;
  processEnv: Record<string, string | undefined>; execDir: string; extraPath: string[];
  defaultTimeoutS?: number;      // 300 (config exit_check.default_timeout_s)
  maxOutputBytes?: number;       // 1048576 (config exit_check.max_output_bytes)
}
export interface ExitOps {
  scopeCheck(contract: ExitContract, changed: string[]): CheckResultInput;
  protectedCheck(contract: ExitContract, changed: string[]): CheckResultInput;
  emptyDiffCheck(contract: ExitContract, changed: string[]): CheckResultInput;
  runContract(taskId: TaskId, contract: ExitContract): Promise<CheckResultInput[]>;
  classifyQa(verdict: QaVerdict, builderProfileId: ProfileId, qaProfileId: ProfileId): { outcome: 'pass' | 'fail'; reasons: string[] };
  qaScopeCheck(entries: Array<{ status: string; path: string }>): CheckResultInput;   // additive, section 5
  runFinalCheck(cwd: string, argv: Argv, timeoutS: number): Promise<CheckResultInput>;   // additive, section 4
}
```
`scopeCheck`, `protectedCheck`, `emptyDiffCheck`, `classifyQa`, `qaScopeCheck` are pure (no I/O, no clock). Only `runContract` executes processes.

## 1. Contract schema, defaults, normalization

`contract.schema.json` equals the `ExitContract` type with these decisions (mini-jsonschema keywords only):

| Field | Rule |
| --- | --- |
| `scope.allow` | required, 1 to 50 globs |
| `scope.deny` | optional (default `[]`), up to 50 globs |
| `protected` | optional (default `[]`), up to 100 globs |
| `creates` | optional (default `[]`), up to 50 literal repo-relative paths (no glob characters `* ? [ ] { } !`) |
| `allow_empty` | optional boolean (default `false`) |
| `checks` | required, 1 to 20 items |
| glob | string 1 to 200 chars; must not start with `/`, `!` or `./`; no `..` path segment; no backslash or control character |
| `checks[].id` | `^[a-z0-9_-]+$`, 1 to 40 chars, unique within the contract (semantic rule S5) |
| `checks[].label` | 1 to 120 chars |
| `checks[].argv` | array of 1 to 64 strings, each at most 1000 chars. Never a string |
| `checks[].expect` | object with at least one of `exit` (integer 0 to 255), `stdout_contains` (string 1 to 500), `stdout_regex` (string 1 to 500); no other keys |
| `checks[].timeout_s` | optional integer 1 to 3600; default `exit_check.default_timeout_s` (300) |
| any object | no extra properties |

`normalizeContract` validates with the schema and returns a complete `ExitContract` with defaults filled: `scope.deny=[]`, `protected=[]`, `creates=[]`, `allow_empty=false`, `timeout_s=300`. The effective exit expectation is `expect.exit ?? 0`; all present expectations must hold (AND): exit code equals it, stdout contains `stdout_contains`, stdout matches `stdout_regex`. `CheckExpect` in `types.ts` has all three keys. The planner contract used internally for the planner role is `PLANNER_CONTRACT = {scope:{allow:[],deny:[]},protected:[],creates:[],allow_empty:true,checks:[]}` (never validated by the schema).

## 2. Glob semantics (scope, protected, creates)

1. Library `picomatch`, always `picomatch(glob, { dot: true, nocase: false, windows: false, nonegate: true })`. `compileGlobs(globs)` compiles each once and returns `path => globs.some(m => m(path))`. Brace expansion and extglobs stay enabled (picomatch default). Verified with picomatch: `src/**` matches `src/a.ts`, `src/a/b/c.ts`, `src/.hidden/x`, `src` and not `srcx/a.ts`; `src/*.ts` does not match `src/a/b.ts`; `*.md` matches `README.md` and not `docs/a.md`; `**/*.test.*` matches `c.test.ts` and `a/b/c.test.ts`; `SRC/**` does not match `src/a`.
2. Paths are repo-relative with `/` separators exactly as `git diff --name-only -z` prints them (git-spec E3). No normalization is applied; a backslash is an ordinary character and will not match a glob.
3. **Deletions** are changed paths like any other: they must be inside `allow` and outside `deny`. **Renames**: `diffNames` uses `--no-renames`, so a rename appears as a deleted old path and an added new path and both are checked. **Symlinks and submodules**: the path of the link (or gitlink) is checked; the target is never followed. A symlink whose path is allowed passes the scope check (the policy layer, not this check, stops writes through symlinks).
4. **Reserved paths**: a changed path equal to `.git`, starting with `.git/`, or starting with `.orch/` is always a violation, even if an allow glob matches. (They are excluded from git by `info/exclude`, so they appear only if tracked; this is a safety net.) `.claude/` paths are ordinary paths.
5. A path is in scope iff it matches at least one `allow` glob and no `deny` glob.
6. `protected`: a changed path matching any `protected` glob is a violation unless the path is listed literally in `contract.creates` (a file the plan says this task creates).
7. Output order: violations are sorted ascending by byte order, unique.

## 3. The three checks (all pure)

All return `exit_code: null`, `duration_ms: 0`.

| Function | `kind` | `check_id` | `label` | Rule | `output_tail` |
| --- | --- | --- | --- | --- | --- |
| `scopeCheck` | `scope` | `scope` | `Scope check` | pass iff every changed path is in scope (section 2) | pass: `all <n> changed file(s) are in scope`, or `no changed files` when `n = 0`. fail: first line `out of scope: <k> file(s)`, then one violating path per line (at most 50; a reserved violation is printed as `<path> (reserved)`), then `... and <m> more` when `k > 50` |
| `protectedCheck` | `protected` | `protected` | `Protected files unchanged` | pass iff no changed path matches `protected` (exemption in 2.6) | pass: `no protected files changed`. fail: `protected file(s) changed: <k>` then the paths (at most 50, then `... and <m> more`) |
| `emptyDiffCheck` | `empty_diff` | `empty_diff` | `Non-empty diff` | fail iff `changed.length === 0 && !contract.allow_empty` | pass: `<n> file(s) changed`, or `empty diff allowed` when `n = 0` and `allow_empty`. fail: `no files changed (allow_empty is false)` |

Status is `pass` or `fail` only. Engine order: `scopeCheck`, `protectedCheck`, `emptyDiffCheck`; if any fails, `runContract` is not called (so no contract rows exist), the task takes event `checks_fail` with `last_failure` = the failing output tails joined by a blank line.

## 4. Contract runner, `runContract(taskId, contract)`

Checks run **sequentially in array order**; every check runs even after an earlier failure (the builder sees all failures at once); no check is retried: **a failed check is a failure, no rerun, no flaky acceptance.**

For each check `c`:
1. `cwd = worktreePath(taskId)`. `env = buildAgentEnv({processEnv, execDir, extraPath})` (git-spec section 2: allow-list only, no `CLAUDE_CONFIG_DIR`, no credentials, `CI=1`). `argv = c.argv` unchanged (no shell, no placeholder expansion, no glob expansion). `timeoutMs = (c.timeout_s ?? defaultTimeoutS) * 1000`. `maxOutputBytes = deps.maxOutputBytes`. Stdin is closed (no `stdin` option).
2. Call `exec.run(argv, {cwd, env, timeoutMs, maxOutputBytes})`. The `Exec` implementation must start the child in its own process group and, on timeout, send SIGTERM to the group, then SIGKILL to the group after 10000 ms (`types.ts` `ExecOptions` comment; see fix-requests).
3. Classify in this order (first match decides `status`; `markers` are extra lines appended by `combineOutput`):
   - `exec.run` rejected (spawn failure): `status 'error'`, `exit_code null`, `duration_ms 0`, marker `[spawn failed: <message>]`, stdout and stderr empty.
   - `timedOut`: `status 'timeout'`, `exit_code = result.exitCode` (normally null), marker `[timed out after <timeout_s>s]`.
   - `exitCode === null` (killed by a signal, not our timeout): `status 'error'`, marker `[killed by signal <signal>]`.
   - `exitCode !== (expect.exit ?? 0)`: `status 'fail'`, marker `[expected exit <e>, got <c>]`.
   - `expect.stdout_contains` set and `stdout` does not include it (case-sensitive, substring of the full captured stdout, not of the tail): `status 'fail'`, marker `[stdout does not contain "<s>"]` (`s` cut to 100 chars).
   - `expect.stdout_regex` set: compile `new RegExp(pattern, 'm')`; a compile error gives `status 'error'`, marker `[invalid stdout_regex: <message>]`; no match against the full stdout gives `status 'fail'`, marker `[stdout does not match /<pattern>/]` (pattern cut to 100 chars).
   - otherwise `status 'pass'`.
   Failed expectations accumulate: if the exit code is wrong and `stdout_contains` is also missing, both markers are added in the order above, status `fail`.
4. If `result.truncated`, add the marker `[output truncated at <maxOutputBytes> bytes]` (any status).
5. Result row: `{kind:'contract', check_id: c.id, label: c.label, status, exit_code: result.exitCode, duration_ms: result.durationMs, output_tail: tailOutput(combineOutput(result.stdout, result.stderr, markers))}`.

Mapping to `check_result` columns: `kind='contract'`, `check_id`, `label`, `status` (one of `pass fail error timeout skipped`; the runner never emits `skipped`), `exit_code`, `duration_ms`, `output_tail`. Total timeout of a contract is not capped beyond the sum of its checks (at most 20 x 3600 s; the planner keeps them short).

**`runFinalCheck(cwd, argv, timeoutS)`** (additive): runs one command with `expect {exit:0}` in `cwd` (the merge worktree) using steps 1 to 5 above and returns one row with `kind:'final'`, `check_id:'final'`, `label:'Full test suite'`. The engine stores it with `task_id` null.

**`fast_test`** (decision B7) is not run by `runContract`. `GitOps.mergeTask` runs the run's `fast_test` argv in the merge worktree (git-spec section 6, same env, timeout 600 s). The engine turns `MergeResult` into rows: green gives `{kind:'fast_test', check_id:'fast_test', label:'Fast test after merge', status:'pass', exit_code:0, duration_ms:0, output_tail:''}`; `red` gives the same with `status:'fail'`, `exit_code:null`, `output_tail: output`. `kind 'final'` rows come from `runFinalCheck`.

## 5. QA scope (new test files only)

The QA role may only add NEW files matching `QA_TEST_GLOBS` (single constant exported by `ports.ts`, also used by policy and prompts) and must not touch `protected` paths. The engine records `sinceSha = HEAD` before the QA session, runs `finalCommit`, then calls `GitOps.diffStatusSince(taskId, sinceSha)` and `qaScopeCheck(entries)`: `kind 'scope'`, `check_id 'qa_scope'`, `label 'QA scope check'`; fail iff any entry has `status !== 'A'`, or its `path` does not match a `QA_TEST_GLOBS` glob (same picomatch options), or the path is reserved (2.4). Output: pass `all <n> added file(s) are test files`; fail `qa changed files outside new test files: <k>` then `<status> <path>` lines.

## 6. Output helpers (core)

`combineOutput(stdout, stderr, markers)`: strip trailing `\n` characters from `stdout` and `stderr`; parts = `[]`; push `stdout` if non-empty; push `"--- stderr ---\n" + stderr` if `stderr` non-empty; push each marker; return `parts.join("\n")`.

`tailOutput(text, maxLines = 200, maxBytes = 65536)`:
1. Replace `\r\n` with `\n`, then every remaining `\r` with `\n`.
2. Delete ANSI CSI sequences (`/\u001b\[[0-9;?]*[ -\/]*[@-~]/g`) and OSC sequences (`/\u001b\][^\u0007\u001b]*(\u0007|\u001b\\)/g`), then delete control characters other than `\n` and `\t` (`/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g`).
3. Remove all trailing `\n`.
4. Split on `\n`; keep the last `maxLines` lines; join with `\n`.
5. If the UTF-8 byte length exceeds `maxBytes`: take the last `maxBytes` bytes, decode as UTF-8, delete leading U+FFFD characters, and if the cut happened inside a line (the kept text does not start right after a `\n` of the pre-cut text) delete everything up to and including the first `\n` of the kept text when one exists.
6. Return the result (`""` for empty input).

## 7. QA gate, `classifyQa(verdict, builderProfileId, qaProfileId)`

Rules in order; the first that applies decides:
1. **Independence**: `qaProfileId === builderProfileId` gives `{outcome:'fail', reasons:['qa_not_independent: qa profile <id> equals builder profile']}` (fail closed; `pickProfile` already prevents it).
2. Otherwise collect reasons: if `verdict.verdict === 'fail'`: `verdict_fail: <summary cut to 300 chars>`; then for every finding with `severity === 'high'` in array order: `high_finding: <file ?? "-"><":" + line if line not null> <reason cut to 300 chars>`.
3. `outcome = 'fail'` if rule 2 produced at least one reason, else `'pass'` (reasons `[]`). **Any `high` finding forces `fail` even when `verdict` is `pass`.** `medium`, `low` and `info` findings never fail a task; they are stored by the engine (`record_findings`) and shown in the UI.

`normalizeVerdict(raw)`: before validation, truncate `summary` to 2000, each `reason` to 1000, each `file` and `tests_added` item to 300/300, and cut `findings` and `tests_added` to 50 items (the orchestrator truncates and never fails on overlong content, prompt-spec section 6.7); then validate against `verdict.schema.json` and throw `VerdictError` listing the errors. The verdict file is `.orch/out/verdict.json` (at most 262144 bytes; larger is a format failure). The input pack and prompt belong to prompt-spec.md.

## 8. Contract semantic validation, `validateContractSemantics(contract, ctx)`

`ctx = { baseFiles: ReadonlySet<string>; earlierCreates: ReadonlySet<string> }` (files on the base branch, from `git ls-tree`; `creates` of the task's transitive dependencies). Returns problem strings (empty = valid), used at plan approval (decision B6):

| Rule | Check |
| --- | --- |
| S1 | `argv[0]` matches `^[A-Za-z0-9_.@+/-]+$` (a shell string such as `"pnpm test"` fails) |
| S2 | `basename(argv[0])` is not in `sh bash zsh dash ksh fish csh tcsh cmd powershell pwsh env sudo doas su xargs nohup timeout nice eval exec command time watch` |
| S3 | no `scope.allow` glob matches any of the probe paths `.orch/probe`, `.git/config`, `.claude/settings.json` (so `**` is refused) |
| S4 | every `creates` path matches at least one `scope.allow` glob and no `scope.deny` glob |
| S5 | check ids are unique |
| S6 | every `stdout_regex` compiles |
| S7 | every argv element at index 1 or more that does not start with `-`, contains no `=` or `://`, is not absolute, and either contains `/` or matches `\.[A-Za-z][A-Za-z0-9]{0,4}$` is treated as a repo path (a leading `./` is dropped): it must be in `baseFiles`, `earlierCreates` or `contract.creates` |

Problem text format: `S<k> check <id>: <detail>` (S3 and S4: `S<k> scope: <detail>`).

## 9. Worked examples (all exact)

Scope contract `C1`: `scope.allow = ["src/**","test/**"]`, `scope.deny = ["src/generated/**"]`, `protected = ["package.json","pnpm-lock.yaml","test/fixtures/**"]`, `creates = ["test/new.test.ts"]`, `allow_empty = false`.

| # | Call | Output |
| --- | --- | --- |
| 1 | `scopeCheck(C1, ["src/a.ts","test/a.test.ts"])` | `{kind:"scope",check_id:"scope",label:"Scope check",status:"pass",exit_code:null,duration_ms:0,output_tail:"all 2 changed file(s) are in scope"}` |
| 2 | `scopeCheck(C1, ["src/a.ts","README.md"])` | status `fail`, `output_tail:"out of scope: 1 file(s)\nREADME.md"` |
| 3 | `scopeCheck(C1, ["src/generated/x.ts"])` (deny beats allow) | status `fail`, `"out of scope: 1 file(s)\nsrc/generated/x.ts"` |
| 4 | rename `src/old.ts` to `docs/new.ts`: `scopeCheck(C1, ["docs/new.ts","src/old.ts"])` | status `fail`, `"out of scope: 1 file(s)\ndocs/new.ts"` (the old path is in scope) |
| 5 | deletion: `scopeCheck(C1, ["src/a.ts"])` where `src/a.ts` was deleted | status `pass`, `"all 1 changed file(s) are in scope"` |
| 6 | `scopeCheck(C1, [])` | status `pass`, `"no changed files"` |
| 7 | contract with `allow:["**"]`: `scopeCheck(.., [".orch/out/result.json",".git/config","a.ts"])` | status `fail`, `"out of scope: 2 file(s)\n.git/config (reserved)\n.orch/out/result.json (reserved)"` |
| 8 | `scopeCheck(C1, ["SRC/a.ts","src\\b.ts"])` (case and backslash) | status `fail`, `"out of scope: 2 file(s)\nSRC/a.ts\nsrc\\b.ts"` |
| 9 | `scopeCheck(C1, ["src/.env"])` (dot files match with `dot:true`) | status `pass` |
| 10 | `protectedCheck(C1, ["package.json","src/a.ts"])` | `{kind:"protected",check_id:"protected",label:"Protected files unchanged",status:"fail",...,output_tail:"protected file(s) changed: 1\npackage.json"}` |
| 11 | `protectedCheck(C1, ["test/new.test.ts"])` (listed in `creates`) | status `pass`, `"no protected files changed"` |
| 12 | `protectedCheck(C1, ["test/fixtures/data.json"])` | status `fail`, `"protected file(s) changed: 1\ntest/fixtures/data.json"` |
| 13 | `emptyDiffCheck(C1, [])` | `{kind:"empty_diff",check_id:"empty_diff",label:"Non-empty diff",status:"fail",...,output_tail:"no files changed (allow_empty is false)"}` |
| 14 | `emptyDiffCheck({...C1,allow_empty:true}, [])` | status `pass`, `"empty diff allowed"` |
| 15 | `emptyDiffCheck(C1, ["a"])` | status `pass`, `"1 file(s) changed"` |

`runContract` examples (one check `{id:"unit",label:"Unit tests",argv:["pnpm","test"],expect:{exit:0},timeout_s:60}`; the fake `Exec` returns the given result; every row has `kind:"contract",check_id:"unit",label:"Unit tests"`):

| # | `ExecResult` (exit, stdout, stderr, timedOut, signal) | Row |
| --- | --- | --- |
| 16 | `0, "ok 3 tests\n", "", false, null`, durationMs 1200 | `status:"pass",exit_code:0,duration_ms:1200,output_tail:"ok 3 tests"` |
| 17 | `1, "FAIL a\n", "boom\n", false, null`, durationMs 800 | `status:"fail",exit_code:1,output_tail:"FAIL a\n--- stderr ---\nboom\n[expected exit 0, got 1]"` |
| 18 | `null, "", "", true, "SIGTERM"`, durationMs 60010 | `status:"timeout",exit_code:null,output_tail:"[timed out after 60s]"` |
| 19 | check with `expect:{stdout_contains:"PASS"}`, result `0, "all fine\n"` | `status:"fail",exit_code:0,output_tail:"all fine\n[stdout does not contain \"PASS\"]"` |
| 20 | check with `expect:{stdout_regex:"("}`, result `0, "x\n"` | `status:"error",exit_code:0`, `output_tail` is `"x\n[invalid stdout_regex: <JS message>]"` |
| 21 | `exec.run` rejects with `spawn pnpm ENOENT` | `status:"error",exit_code:null,duration_ms:0,output_tail:"[spawn failed: spawn pnpm ENOENT]"` |
| 22 | `null, "partial\n", "", false, "SIGKILL"` | `status:"error",exit_code:null,output_tail:"partial\n[killed by signal SIGKILL]"` |
| 23 | check with `expect:{exit:2}`, result `2, "bad input\n"` | `status:"pass",exit_code:2,output_tail:"bad input"` |
| 24 | check with `expect:{exit:0,stdout_regex:"^total: [0-9]+$"}`, result `0, "x\ntotal: 12\n"` | `status:"pass"` (the `m` flag lets `^` and `$` match a line) |

`tailOutput` and `classifyQa`:

| # | Call | Output |
| --- | --- | --- |
| 25 | `tailOutput("a\nb\nc\nd\ne\n", 3)` | `"c\nd\ne"` |
| 26 | `tailOutput("x\r\ny\rz\u001b[31mred\u001b[0m\n")` | `"x\ny\nzred"` |
| 27 | `tailOutput("", 200)` | `""` |
| 28 | `classifyQa({verdict:"pass",summary:"ok",findings:[],tests_added:[]}, "pf_aaaaaa", "pf_bbbbbb")` | `{outcome:"pass",reasons:[]}` |
| 29 | `classifyQa({verdict:"pass",summary:"ok",findings:[{severity:"high",file:"src/a.ts",line:7,reason:"SQL built from input"}],tests_added:[]}, "pf_aaaaaa","pf_bbbbbb")` | `{outcome:"fail",reasons:["high_finding: src/a.ts:7 SQL built from input"]}` |
| 30 | `classifyQa({verdict:"fail",summary:"Wrong output",findings:[{severity:"high",file:null,line:null,reason:"crash"},{severity:"medium",file:"b.ts",line:1,reason:"naming"}],tests_added:[]}, ...)` | `{outcome:"fail",reasons:["verdict_fail: Wrong output","high_finding: - crash"]}` |
| 31 | `classifyQa({verdict:"pass",summary:"ok",findings:[{severity:"medium",file:"a.ts",line:2,reason:"x"},{severity:"low",file:null,line:null,reason:"y"}],tests_added:[]}, "pf_a","pf_b")` | `{outcome:"pass",reasons:[]}` |
| 32 | `classifyQa({verdict:"pass",summary:"ok",findings:[],tests_added:[]}, "pf_aaaaaa","pf_aaaaaa")` | `{outcome:"fail",reasons:["qa_not_independent: qa profile pf_aaaaaa equals builder profile"]}` |
| 33 | `qaScopeCheck([{status:"A",path:"test/x.test.ts"},{status:"M",path:"src/a.ts"}])` | status `fail`, `output_tail:"qa changed files outside new test files: 1\nM src/a.ts"` |
| 34 | `validateContractSemantics` with a check argv `["bash","-c","pnpm test"]` | `["S2 check unit: argv[0] \"bash\" is a shell or wrapper"]` |
| 35 | `validateContractSemantics` with argv `["pnpm","exec","vitest","run","test/missing.test.ts"]`, `baseFiles` without that path, empty `creates` | `["S7 check unit: test/missing.test.ts is not on the base branch and not created by an earlier task"]` |

## 10. Tests the reference implementation must include

Every row of section 9 as a unit test; schema tests for all `schemas/examples/*.json` (`validate-exit.mjs` already runs them); a property test that `scopeCheck` output never changes when `changed` is permuted; a runner test with a real child process for timeout (a `node -e "setInterval(()=>{},1e3)"` check with `timeout_s: 1` returns `status 'timeout'` and the process group is dead after 12 s) and for the env (a check printing `process.env` JSON contains none of `GH_TOKEN`, `GITHUB_TOKEN`, `SSH_AUTH_SOCK` even when set in `processEnv`, and contains `CI=1` and `GIT_CONFIG_GLOBAL=/dev/null`).
