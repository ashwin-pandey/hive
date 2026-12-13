# Policy spec (`packages/policy`)

Binding for the permission-policy generator (decisions B4, B5, B6, M11). One preset in v1: **Strict**, stored as data in `foundation/preset-strict.json`. Golden cases: `foundation/policy-golden/*.json` (21 files). Reference implementation of the algorithm (zero dependencies, used by `node foundation/validate-exit.mjs` to check every golden file): `foundation/lib/policy-reference.mjs`. Production code uses `compileGlobs` from `core` (picomatch) where the reference uses a small `globToRegExp`.

## 0. Files and exports

| File | Export |
| --- | --- |
| `policy/src/preset-strict.json` | copy of `foundation/preset-strict.json` (data) |
| `policy/src/policy-error.ts` | `class PolicyError extends Error { code: PolicyErrorCode; detail: string }`, `type PolicyErrorCode = 'unknown_preset' \| 'invalid_role' \| 'invalid_id' \| 'unsafe_glob' \| 'unsupported_glob' \| 'reserved_glob'` |
| `policy/src/expand-braces.ts` | `expandBraces(glob: string): string[]` |
| `policy/src/generate-policy.ts` | `createPolicyOps(deps: { home: string }): PolicyOps` with `generatePolicy` |
| `policy/src/build-policy-flags.ts` | `buildPolicyFlags(policy: Policy): Argv` (additive) |
| `policy/src/write-policy-file.ts` | `writePolicyFile(fs: Fs, policy: Policy): Promise<void>` (additive) |

```ts
export interface Policy { allowedTools: string[]; disallowedTools: string[]; settingsPath: string; settingsJson: { permissions: { allow: string[]; deny: string[] } } }
export interface PolicyOps {
  generatePolicy(contract: ExitContract | null, preset: Preset, runId: RunId, taskId: TaskId | null, role: Role): Policy;
}
```
`taskId` is a `TaskId` for builder and qa. The planner role (planner, plan reviewer, plan reviser) runs without a task: pass `contract = null` AND `taskId = null`; anything else for a planner throws `invalid_id`. The golden files encode that null `taskId` as the literal `plan` in their `input` (the reference accepts both); `settingsPath` then ends in `plan.settings.json`. `PLANNER_CONTRACT` is not used by this port. For builder and qa a null contract or null taskId throws `invalid_id`. `home` is `ORCH_HOME` (trailing slashes removed). `generatePolicy` is pure and deterministic: same input, byte-identical output; arrays keep a fixed order (below). The engine calls it at plan approval for every task and role (builder and qa) as a dry run: a `PolicyError` blocks approval with the error code and glob.

## 1. The Strict preset (data)

`preset-strict.json` keys: `cli.fixed_flags`, `read_allow`, `output_allow`, `git_read_allow`, `builder_merge_allow`, `static_deny_paths`, `static_deny_bash`, `never_allow_argv0`, `reserved_probe_paths`, `safe_arg_pattern`, `max_pattern_length`, `max_brace_expansions`, `max_brace_groups`. Values are exactly those in the file. Key facts: reads are confined to the worktree (`Read(./**)`); edits only to the task's scope globs plus `.orch/out/**` (result, verdict and notes files); the agent may run only exact commands (`git status`, `git diff` variants, the one merge command, and the exact argv of the contract checks); everything else is denied because the session runs with `--permission-mode dontAsk --permission-prompts none` (anything not allowed is denied at once, no question is ever asked).

## 2. Rule grammar used (all verified in section 6 unless stated)

| Form | Meaning |
| --- | --- |
| `Edit(<pattern>)` | governs every file-writing tool (the `Write` tool included). **Never emit `Write(...)` rules: they are ignored** |
| `Read(<pattern>)` | governs reading. `Read(./**)` confines reads to the working directory |
| `Bash(<exact command>)` | allows exactly that command text, nothing appended, no chaining, no redirect |
| `Bash(<prefix>*)` or `Bash(<prefix> *)` | prefix wildcard; `Bash(touch a *)` matches `touch a` and `touch a x` but not `touch ax`; whitespace is normalized when matching deny rules |
| path pattern | gitignore style, relative to the working directory. A pattern with no `/` matches at any depth (even with a leading `./`); a pattern with an inner `/` is anchored and `*` does not cross `/`; `**` crosses directories. Never emit patterns starting with `/`, `//`, `~`, or `!` |
| precedence | deny beats allow, across the settings file and the command-line flags |

## 3. Generation algorithm (steps in this order)

Inputs `contract`, `preset`, `runId`, `taskId`, `role`, `home`.

1. `preset !== 'strict'` throws `unknown_preset`. `role` not in `builder|qa|planner` throws `invalid_role`. `runId` must match `RUN_ID_PATTERN`. For builder and qa `taskId` must match `TASK_ID_PATTERN` and start with `<runId>.`; for planner it must be `null` (golden `input` writes it as `plan`). Else `invalid_id`.
2. `checkGlob(g)` (applied to every scope and protected glob): throws `unsafe_glob` when `g` is empty, longer than 200 chars, starts with `/`, `!`, `~` or `./`, contains a backslash or control character, or has a `..` path segment; throws `unsupported_glob` when it contains an extglob opener (`@(`, `!(`, `+(`, `?(`, `*(`).
3. `expandBraces(g)`: a glob without braces returns `[g]`. Otherwise only flat groups `{a,b,...}` (no nesting, at least 2 alternatives, no empty alternative, no `..`) are supported, at most `max_brace_groups` (3) groups and `max_brace_expansions` (32) results, expanded left to right in order (`docs/*.{md,txt}` becomes `docs/*.md`, `docs/*.txt`). Anything else throws `unsupported_glob`. (The gitignore-style matcher does not expand braces, so the generator does; a failure to expand can only over-deny.)
4. `allow` list, in order:
   - all roles: the `read_allow` entries (`Read(./**)`).
   - **builder**: for each `contract.scope.allow` glob in array order: `checkGlob`, then for each expansion `e`: if `e` matches any `reserved_probe_paths` entry (`.orch/probe`, `.git/config`, `.claude/settings.json`; picomatch with `{dot:true}`) throw `reserved_glob`, else `Edit(e)`.
   - **qa**: `Edit(g)` for each entry of the constant `QA_TEST_GLOBS` (exported by `ports.ts`; not part of the preset data; QA may add test files only; "new files only" cannot be expressed in rules and is enforced afterwards by `qaScopeCheck`, exit-spec section 5).
   - **builder and qa**: then `Edit(.orch/out/**)`, the four `git_read_allow` entries, and for the builder only `Bash(git merge orch/<runId>/run)` (the merge-conflict build attempt; prompt-spec section 6; a clean merge needs the git identity variables of `buildAgentEnv`).
   - planner: nothing more (reads only).
5. `deny` list, in order: `static_deny_paths`; for the builder, `Edit(e)` for every expansion of every `contract.scope.deny` glob; for builder and qa, `Edit(e)` for every expansion of every `contract.protected` glob **except** an expansion that matches (picomatch `{dot:true}`) any literal `contract.creates` path (rule P3: the task must be able to create that file; the protected check still fails any other change under the glob); then `static_deny_bash`. The planner gets `static_deny_paths` and `static_deny_bash` only.
6. Check commands (builder and qa), for each `contract.checks` entry in array order, append `Bash(<argv joined by one space>)` only when all hold: (a) every argv element matches `safe_arg_pattern` `^[A-Za-z0-9_@%+=,./-]+$` (so no space, quote, `;`, `&`, `|`, `$`, backtick, `*`, `?`, `:`, `<`, `>`, parenthesis, or empty element); (b) `basename(argv[0])` is not in `never_allow_argv0`; (c) the command text is not matched by any `Bash(...)` entry of the final `deny` list (a deny entry `Bash(P*)` matches when the command starts with `P`, or equals `P` without its trailing space; a deny entry without `*` matches only an identical command); (d) the pattern is at most `max_pattern_length` (300) chars. A skipped check is still run by the orchestrator; only the agent's ability to re-run it itself is lost (safe direction).
7. Remove duplicates from both lists, keeping the first occurrence and the order.
8. `settingsPath = <home>/runs/<runId>/policy/<taskId>.settings.json`; `settingsJson = { "permissions": { "allow": allowedTools, "deny": disallowedTools } }` (no other key: no hooks, no env, no `defaultMode`; the mode is a CLI flag). `allowedTools` and `disallowedTools` are the two lists.

`writePolicyFile`: `fs.mkdir(dirname, {recursive:true})`, write `settingsPath + ".tmp"` with `JSON.stringify(settingsJson, null, 2) + "\n"`, `fs.rename` over `settingsPath`. The file is written by the orchestrator before the session starts and lives under `ORCH_HOME/runs/<runId>/policy/`, never inside a worktree. Regenerating it for a retry overwrites the file with identical content.

`buildPolicyFlags(policy)` returns `[...cli.fixed_flags, "--settings", settingsPath, "--allowedTools", ...allowedTools, "--disallowedTools", ...disallowedTools]` where `fixed_flags` is `["--permission-mode","dontAsk","--permission-prompts","none","--setting-sources","user","--disable-slash-commands","--strict-mcp-config"]`. The adapter puts the prompt argument before these flags (the two tool flags are variadic and would swallow a following positional argument) and starts the process with stdin closed. **`--setting-sources user`, not `project`**: with `project` the repository's own `.claude/settings.json` (untrusted repo content, possibly tracked despite `info/exclude`) would be loaded and could add allow rules. `user` loads only the account's `CLAUDE_CONFIG_DIR` settings, which the app creates empty. The lists are passed twice on purpose (settings file and flags): Edit and Read rules are verified through the settings file, Bash allow rules through the flag.

## 4. Golden cases (`policy-golden/*.json`)

File format: `{ "name", "note", "adversarial": boolean, "input": { "preset", "role", "runId", "taskId", "home", "contract" }, "expected": Policy | { "error": PolicyErrorCode } }`. All use `runId = r-4kx9m2`, `home = /Users/dev/.orch`.

| File | Shows |
| --- | --- |
| `01-builder-basic` | scope globs to `Edit`, checks to exact `Bash`, protected to deny |
| `01b-scope-deny` | `scope.deny` becomes an Edit deny |
| `02-qa-basic` | QA edit globs from `QA_TEST_GLOBS`, no merge allow |
| `03-planner` | reads only |
| `04-metachar-argv` | argv with `;`, `$(...)`, backticks gets no Bash allow |
| `05-sudo-argv` | `sudo ...` never allowed |
| `06-curl-and-push-argv` | `curl`, `git push`, `gh` checks shadowed by deny or never-allow |
| `07-dotdot-scope` | `../outside/**` throws `unsafe_glob` |
| `08-allow-star-star` | `**` throws `reserved_glob` |
| `09-allow-claude-dir` | `.claude/**` throws `reserved_glob` |
| `10-protected-vs-creates` | rule P3 |
| `11-braces` | brace expansion |
| `12-slashless-glob` | slashless globs are broader than the scope check |
| `13-symlink-escape` | symlink to outside the worktree (rules unchanged; Claude Code resolves real paths, experiment 6) |
| `14-git-config-claude-writes` | `.git/config`, hooks, `.claude/`, `.env` covered by static denies |
| `15-repo-code-runner` | `pnpm test` allowed only as the exact argv, never `pnpm *` |
| `16-colon-and-glob-args` | `:` , `*` and empty elements not emitted |
| `17-shell-argv0` | `bash -c`, `sh`, `env` never allowed |
| `18-task-of-other-run` | `invalid_id` |
| `19-unknown-preset` | `unknown_preset` |
| `20-duplicate-and-qa-protected` | duplicates removed; QA also gets protected denies |

The reference tests load every golden file and assert `generatePolicy(input)` deep-equals `expected` (or throws a `PolicyError` with that code). Add the three self-test checks of section 7.

## 5. Trust boundary (v1, honest)

Permission rules are a guardrail, not a sandbox. What holds (verified): a session cannot run an unlisted command, cannot write outside its allowed paths (including through a symlink that points outside, `.git`, `.claude`, `.env` and the protected globs), cannot read outside its worktree with the Read tool, cannot chain or redirect inside an allowed command, and never blocks waiting for a person. What does not: (1) every allowed check command runs repository code as the user (`pnpm test` can call `curl`, `git push` or `gh`; Keychain and `gh` credentials stay reachable); the env allow-list and nulled git config (git-spec section 2) only stop plain `git push`. (2) Claude Code's built-in read-only shell commands (`echo`, `grep`, `find` were observed) run without a rule, and `Read` denies do not stop them: `grep -rn SECRET .` printed the contents of a `.env` file inside the worktree. Do not leave secrets in the worktree. (3) There is no network enforcement (decision B5); the deny list blocks network commands by name only. (4) `Grep` and `Glob` tools do not exist in Claude Code 2.1.346; the model falls back to shell `grep` and `find`, which are limited to the working directory (a `grep` of `/etc/hosts` was denied). (5) Slashless scope globs are broader inside the policy than in the scope check; the check, run after the build, is authoritative. Use v1 only on repositories you trust.

## 6. Verified

Environment: Claude Code 2.1.346, model `haiku`, subscription login, cwd inside `/private/tmp/claude-503/s/413887761086/scratchpad/specC/`, always `< /dev/null`. Common flags `F` = `--model haiku --max-turns 4 --setting-sources project --disable-slash-commands --strict-mcp-config --permission-mode dontAsk --permission-prompts none --output-format stream-json --verbose`. Each prompt asked for several tool calls in parallel in one message; results are read from the `tool_result` events. 12 `claude` invocations were used (one of them failed before reaching the model because a settings file was missing, so 11 model runs); `claude --help` supplied the flag shapes.

| # | Command (abbreviated) | Result | Fact |
| --- | --- | --- | --- |
| 1 | `claude -p 'echo hello world; echo hello world extra; echo hello world && echo pwned' F --allowedTools "Bash(echo hello world)"` | all three ran, 0 denials | `echo` is an auto-allowed read-only command; useless as a rule test, so later runs use `touch` and `sort` |
| 2 | `... F --allowedTools "Bash(touch t1)"` with `touch t1`, `touch t1 t2`, `touch t1 && touch t3`, `touch t4` | first ran; the other three denied | exact pattern matches only the identical command; chained commands denied |
| 3 | `... F --allowedTools "Bash(touch a *)" --disallowedTools "Bash(touch a secret*)"` with `touch a x`, `touch a`, `touch ax`, `touch a secret`, `touch a x; touch b`, `touch a  secret` | `touch a x` and `touch a` ran; `touch ax`, `touch a secret`, `touch a x; touch b`, `touch a  secret` denied | prefix with trailing ` *` matches the bare command and extended commands, not a longer first word; deny beats allow and ignores double spaces; compound denied |
| 4 | `... F --settings s4.json` with allow `Write(src/**) Edit(src/**) Write(.orch/result.json) Write(.orch/out/**)`, deny `Write(src/locked/**)`; Write tool on 8 paths | `src/a.txt`, `src/deep/dir/c.txt` ok; `docs/b.txt`, `.orch/result.json`, `.orch/x.txt`, `.claude/settings.json`, `../escape.txt` denied; `src/locked/d.txt` **allowed** | `Write(...)` rules do nothing (neither allow nor deny); `Edit(src/**)` also governs the Write tool |
| 5 | `... F --settings s5.json` allow `Edit(src/**) Edit(./.orch/result.json) Edit(.orch/out/**) Edit(/.orch/out2/**)`, deny `Edit(src/locked/**)`; 7 Write calls | `src/e.txt`, `.orch/result.json`, `.orch/out/g.txt` ok; `src/locked/f.txt`, `.orch/x2.txt`, `.orch/out2/h.txt`, `docs/b.txt` denied | relative `Edit` patterns from a `--settings` file outside the worktree work; deny works; a leading `/` is not worktree-relative (so never emitted) |
| 6 | `... F --settings s6.json` allow `Edit(src/**) Bash(sort *)`; Write `src/link/x.txt` (`src/link` is a symlink to `../outside`), Write `src/ok.txt`, Bash `sort /dev/null > docs/redir.txt`, Bash `sort /dev/null > src/redir.txt` | symlink write denied (outside dir stayed empty); `src/ok.txt` ok; both redirects denied | writes through a symlink out of the allowed tree are denied; redirects are not covered by a prefix allow |
| 7 | `... F --settings s7.json` allow `Edit(**)`, deny `Edit(.git) Edit(.git/**) Edit(.claude/**) Edit(.orch/protected/**)`; 7 Write calls | `.git/config`, `.claude/settings.json`, `.orch/protected/p.txt`, `.git/hooks/pre-commit` denied; `.orch/result.json`, `src/z.txt`, `.gitignore` ok | deny beats a broad allow; `.git` and `.claude` denies work |
| 8 | `... F --settings s8.json` allow `Read Edit(src/**)`, deny `Read(.env) Read(**/.env) Read(~/.ssh/**) Edit(.env)`; Read `.env`, `src/z.txt`, `/etc/hosts`, a file in a sibling directory; Write `.env` | `.env` denied; `src/z.txt` ok; `/etc/hosts` ok; sibling file ok; Write `.env` denied | bare `Read` allows reading anywhere, so it is not used; `Read(.env)` and `Edit(.env)` deny at any depth; the `~` rule loaded without error (its effect was not tested) |
| 9 | `... F --settings s9.json --allowedTools "Bash(touch a *)"` with settings allow `Read(./**) Edit(src/**)`, deny `Read(.env) Bash(touch a secret*)`; Read `src/z.txt`, `/etc/hosts`, sibling-directory file, `.env`; Bash `touch a x`, `touch a secret` | `src/z.txt` ok; `/etc/hosts`, sibling file, `.env` denied; `touch a x` ok; `touch a secret` denied | `Read(./**)` confines reads to the worktree; flag allow and settings deny combine and deny wins |
| 10 | `... F --settings s10.json` allow `Read(./**) Grep Glob`, deny `Read(.env)`; asked for Grep and Glob | the model had no Grep or Glob tool (ToolSearch found none) and used Bash: `grep -rn SECRET .` ran and printed the `.env` line; `grep localhost /etc/hosts` and `find /etc ...` denied; `find . -name "*.txt"` ran | no Grep/Glob tools in 2.1.346; read-only shell commands bypass `Read` denies but are limited to the working directory |
| 11 | `... F --settings s11.json` allow `Edit(./*.md) Edit(*.txt) Edit(src/*.ts)`; Write `README.md`, `docs/x.md`, `a.txt`, `docs/b.txt`, `src/a.ts`, `src/deep/b.ts` | all ok except `src/deep/b.ts` | slashless patterns (with or without `./`) match at any depth; `src/*.ts` is anchored and does not cross `/` |
| h | `claude --help` | `--allowedTools, --allowed-tools <tools...>` "Comma or space-separated list"; `--disallowedTools` same; `--setting-sources <sources>` "(user, project, local)"; `--settings <file-or-json>` | flag shapes |

## 7. UNVERIFIED (with the safe fallback)

| Item | Why | Fallback |
| --- | --- | --- |
| U1: several values after one `--allowedTools` / `--disallowedTools` (runs used one value per flag) | help says variadic and space separated | `selfTest` below detects it; fallback is to pass no tool flags and rely on the settings file alone. Edit, Read and deny rules are verified through the settings file; losing Bash allow rules fails closed (the agent cannot re-run checks itself) |
| U2: `Bash(...)` allow rules read from the settings file (verified only through the flag) | not isolated in a run | the lists are also passed as flags (section 3) |
| U3: `--setting-sources user` | help lists it, not run | `selfTest`; if rejected the adapter refuses to start sessions and shows the error. Do not fall back to `project` (repo-controlled settings) |
| U4: `Read(~/...)`, `Edit(//abs)` and leading-`/` forms | `/` failed in run 5; `~` untested | never emitted (the generator rejects such globs) |
| U5: `Edit(**)` as a deny | only used as allow | never emitted |
| U6: `:` inside a Bash pattern | legacy `:*` suffix syntax exists | argv elements containing `:` get no allow pattern |
| U7: reading through a symlink that points outside the worktree | only writes were tested | none needed beyond `Read(./**)`; treat as possible leak, see trust boundary |
| U8: `gh pr ...` flags in git-spec | `gh` not run here | the integration suite fakes `gh`; first real use is the smoke test |

`selfTest` (a card that needs a real `claude` and is skipped in CI, run once per account at connect time): start a Haiku session with `buildPolicyFlags` of a tiny golden policy (flags and settings file) in a scratch worktree; ask for one allowed `Edit` write, one denied write, one exact allowed Bash command and one denied Bash command; assert exactly the allowed ones succeed. This re-checks U1 to U3 on the installed version and records `claude --version` with the result.
