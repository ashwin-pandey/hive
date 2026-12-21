# Git spec (`packages/git`, plus shared helpers in `packages/core`)

Binding for the git manager. Reference implementation and integration tests are written by Sonnet; Haiku cards may add one subcommand wrapper at a time using the exact argv below. Decisions B1, B3, B4, B7 and C (M6, M10, M11) are implemented here. Types come from `foundation/types.ts` (`RunId`, `TaskId`, `Argv`, `ExitContract`), `foundation/enums.ts` and `foundation/ports.ts` (`Exec`, `Fs`, `Clock`, `GitOps`, `GitOpsDeps`, `OrchPaths`, `GitError`, `MergeResult`; ports.ts is the binding definition of every signature below). Minimum tool versions: `git >= 2.32` (needs `GIT_CONFIG_SYSTEM`), `gh` any version that has `pr create --draft` and `pr list --json`.

Notation: `GIT` = `["git","-c","core.hooksPath=/dev/null","-c","gc.auto=0"]`. `ID` = `["-c","user.name=<git_user_name>","-c","user.email=<git_user_email>","-c","commit.gpgsign=false"]` (values from settings `git_user_name`, `git_user_email`). `M` = mirror directory of the run's repo, `MW` = merge worktree, `TW` = task worktree, all absolute paths (section 1). A relative path given to `git -C M worktree add` is resolved against `M`, so every path passed to git is absolute (verified).

## 0. Files and exports

| File | Export |
| --- | --- |
| `core/src/make-orch-paths.ts` | `makeOrchPaths(home: string): OrchPaths` |
| `core/src/build-orch-env.ts` | `buildOrchEnv(input: OrchEnvInput): Record<string,string>` |
| `core/src/build-agent-env.ts` | `buildAgentEnv(input: AgentEnvInput): Record<string,string>` |
| `core/src/tail-output.ts`, `core/src/combine-output.ts` | `tailOutput(text, maxLines?, maxBytes?)`, `combineOutput(stdout, stderr, markers)` (spec in exit-spec.md section 6) |
| `git/src/git-error.ts` | `class GitError`, `classifyGitError` |
| `git/src/render-pr-body.ts`, `render-pr-title.ts` | `renderPrBody`, `renderPrTitle` |
| `git/src/argv/*.ts` | one pure builder per row of section 4 (`argv` builders take explicit arguments, return `Argv`) |
| `git/src/exec/create-git-ops.ts` | `createGitOps(deps: GitOpsDeps): GitOps` |

```ts
export interface OrchPaths {
  home: string;
  mirrorDir(repo: string): string;            // <home>/mirrors/<owner>__<name>.git
  mergeWorktree(runId: RunId): string;        // <home>/work/<runId>/merge
  taskWorktree(taskId: TaskId): string;       // <home>/work/<runId>/<taskId>
  runWorkDir(runId: RunId): string;           // <home>/work/<runId>
  planWorktree(runId: RunId): string;         // <home>/work/<runId>/plan (detached, read-only; GitOps.addPlanWorktree)
  planDir(runId: RunId): string;              // <home>/runs/<runId>/plan
  resultFile(runId: RunId, n: number, attempt: number): string;  // <home>/runs/<runId>/results/t<n>-a<attempt>.json
  sessionLog(runId: RunId, sessionId: SessionId): string;        // <logDir>/<sessionId>.jsonl (normalized events)
  sessionRaw(runId: RunId, sessionId: SessionId): string;        // <logDir>/<sessionId>.raw.jsonl (raw provider stdout)
  lockFile(): string;                         // <home>/service.lock
  universalFile(): string;                    // <home>/universal.md
  runDir(runId: RunId): string;               // <home>/runs/<runId>
  memoryFile(runId: RunId): string;           // <home>/runs/<runId>/memory.md
  journalFile(runId: RunId): string;          // <home>/runs/<runId>/merge-journal.json
  policyDir(runId: RunId): string;            // <home>/runs/<runId>/policy
  settingsFile(runId: RunId, taskId: string): string; // <policyDir>/<taskId>.settings.json ('plan' for the planner)
  logDir(runId: RunId): string;               // <home>/logs/<runId>
  accountConfigDir(accountId: AccountId): string; // <home>/accounts/<accountId>/claude
  orchestratorLog(): string;                  // <home>/logs/orchestrator.log
}
export const runBranch = (runId: RunId): string => `orch/${runId}/run`;
export const taskBranch = (taskId: TaskId): string => `orch/${runIdOf(taskId)}/t${nOf(taskId)}`;
export const runIdOf = (taskId: TaskId): RunId => taskId.slice(0, taskId.indexOf('.')) as RunId;
```
`repo` must match `^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$` and neither part may be `.` or `..` (else `GitError` kind `invalid_input`). `home` is `config.home` with `~` expanded, overridden by env `ORCH_HOME`. All helper functions are exported from their own file.

```ts
export type GitFaultPoint =
  | 'ensureBare.afterInit' | 'ensureBare.afterRemote' | 'fetch.afterFetch' | 'runBranch.afterUpdateRef'
  | 'worktree.afterAdd' | 'finalCommit.afterAdd' | 'finalCommit.afterCommit' | 'checkpoint.afterAdd'
  | 'merge.afterJournal' | 'merge.afterMerge' | 'merge.afterTest' | 'merge.afterReset'
  | 'merge.afterDoneJournal' | 'push.afterPush' | 'pr.afterCreate' | 'removeWorktree.afterRemove';
export interface GitOpsDeps {
  exec: Exec; fs: Fs; clock: Clock; home: string;
  processEnv: Record<string, string | undefined>;
  extraPath: string[];                                   // extra PATH entries for agent env (setting exit_check.extra_path, default [])
  execDir: string;                                       // dirname(process.execPath)
  getRunInfo(runId: RunId): Promise<{ repo: string; base_branch: string }>;
  getSettings(): Promise<{ git_user_name: string; git_user_email: string }>;
  remoteUrl?(repo: string): string;                      // default: https://github.com/<repo>.git
  fault?(point: GitFaultPoint): void;                    // tests only: called right after the named step; throws to simulate a crash
  sleep?(ms: number): Promise<void>;                     // backoff; default setTimeout
  fastTestTimeoutMs?: number;                            // default 600000
}
```

## 1. Directory layout under `ORCH_HOME` (default `~/.orch`)

```
ORCH_HOME/
  mirrors/<owner>__<name>.git/          bare repo (git init --bare). Refs: refs/remotes/origin/<base>, refs/heads/orch/*
    info/exclude                        contains exactly the lines ".orch/" and ".claude/" (shared by every worktree)
  work/<runId>/merge/                   merge worktree, checked out on orch/<runId>/run (never detached)
  work/<runId>/<taskId>/                task worktree, e.g. work/r-4kx9m2/r-4kx9m2.t3, on branch orch/<runId>/t<n>
  runs/<runId>/memory.md                memory-spec.md
  runs/<runId>/merge-journal.json       section 6
  runs/<runId>/policy/<taskId>.settings.json   policy-spec.md (never inside a worktree)
  accounts/<accountId>/claude/          CLAUDE_CONFIG_DIR of the account
  logs/orchestrator.log                 service log
  logs/<runId>/<sessionId>.jsonl        normalized session events, lines {"ts","event"} (engine; session.log_path)
  logs/<runId>/<sessionId>.raw.jsonl    raw provider stdout (adapter rawLogPath)
  work/<runId>/plan/                    detached read-only worktree for planner-role sessions
  service.lock, universal.md            engine lock file; optional universal instructions override
```
Directories are created with `fs.mkdir(path,{recursive:true})` on first use. The orchestrator never writes under a worktree except through git itself. The `.orch/` directory inside a task worktree holds `.orch/out/result.json`, `.orch/out/verdict.json`, `.orch/out/notes.md` (agent writes) and is excluded from git.

## 2. Environments (decision B4)

`buildOrchEnv` (orchestrator's own `git` and `gh` calls). Exactly these keys, nothing else:

| Key | Value |
| --- | --- |
| `PATH` | `processEnv.PATH` unchanged (must find `git` and `gh`) |
| `HOME`, `USER`, `LOGNAME`, `TMPDIR` | copied from `processEnv` when defined |
| `LC_ALL` | `C` |
| `TERM` | `dumb` |
| `NO_COLOR` | `1` |
| `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM` | `/dev/null` |
| `GIT_TERMINAL_PROMPT` | `0` |
| `GIT_ASKPASS` | `/usr/bin/false` |
| `GH_PROMPT_DISABLED` | `1` |
| `GH_NO_UPDATE_NOTIFIER` | `1` |
| `GH_SPINNER_DISABLED` | `1` |
| passthrough when defined | `GH_TOKEN`, `GITHUB_TOKEN`, `GH_HOST`, `GH_CONFIG_DIR`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, `ALL_PROXY`, `http_proxy`, `https_proxy`, `no_proxy`, `all_proxy`, `SSL_CERT_FILE`, `SSL_CERT_DIR` |

`buildAgentEnv` (agent session and exit-check subprocess; used by `runContract`, the fast test, and the adapter). Input `{processEnv, execDir, extraPath, claudeConfigDir?, identity?: {name,email}}`. Exactly these keys:

| Key | Value |
| --- | --- |
| `PATH` | `[execDir, ...extraPath, "/opt/homebrew/bin","/usr/local/bin","/usr/bin","/bin","/usr/sbin","/sbin"]`, first occurrence wins on duplicates, joined by `:` |
| `HOME` | `processEnv.HOME` unchanged |
| `USER`, `LOGNAME`, `TMPDIR` | copied when defined |
| `LANG` | `en_US.UTF-8` |
| `TERM` | `dumb` |
| `CI` | `1` |
| `NO_COLOR` | `1` |
| `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM` | `/dev/null` |
| `GIT_TERMINAL_PROMPT` | `0` |
| `GIT_ASKPASS` | `/usr/bin/false` |
| `GIT_SSH_COMMAND` | `/usr/bin/false` |
| `CLAUDE_CONFIG_DIR` | only when `claudeConfigDir` is given |
| `GIT_AUTHOR_NAME`, `GIT_COMMITTER_NAME` / `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_EMAIL` | only when `identity` is given (builder sessions, so a clean `git merge orch/<runId>/run` can create its merge commit). Policy still denies `git commit` |
| passthrough when defined | `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, `ALL_PROXY`, lower-case variants, `SSL_CERT_FILE`, `SSL_CERT_DIR`, `NODE_EXTRA_CA_CERTS`, `REQUESTS_CA_BUNDLE` |

Never present in the agent env: `GH_TOKEN`, `GITHUB_TOKEN`, any `GH_*`, `SSH_AUTH_SOCK`, `ANTHROPIC_API_KEY`, `AWS_*`, anything not listed. The result is a plain object with string values; it is passed as the complete `ExecOptions.env`. Golden example (processEnv `{PATH:"/x",HOME:"/Users/a",USER:"a",TMPDIR:"/tmp/t",GH_TOKEN:"tok",SSH_AUTH_SOCK:"/s"}`, execDir `/usr/local/n/bin`, extraPath `["/Users/a/Library/pnpm"]`, no config dir, no identity) gives:
`{"PATH":"/usr/local/n/bin:/Users/a/Library/pnpm:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin","HOME":"/Users/a","USER":"a","TMPDIR":"/tmp/t","LANG":"en_US.UTF-8","TERM":"dumb","CI":"1","NO_COLOR":"1","GIT_CONFIG_GLOBAL":"/dev/null","GIT_CONFIG_SYSTEM":"/dev/null","GIT_TERMINAL_PROMPT":"0","GIT_ASKPASS":"/usr/bin/false","GIT_SSH_COMMAND":"/usr/bin/false"}`.

Only the fetch (B2, so private repositories can be read), the push (section 5.9), the remote branch delete and `gh` calls may authenticate; they use `buildOrchEnv` plus `-c credential.helper=!gh auth git-credential` on that single command. The agent env has no credential helper (system and global git config are nulled), so an HTTPS push asks for a username, terminal prompts are off, and it fails with `could not read Username ... terminal prompts disabled`.

Timeouts (`ExecOptions.timeoutMs`): local git 60000; fetch, push, delete, `gh` 120000; fast test 600000. `maxOutputBytes` 1048576 everywhere.

## 3. Concurrency

`createGitOps` keeps (a) one promise-chain mutex per mirror directory, held during `ensureBare`, `fetchBase`, `createRunBranch`, `addWorktree`, `removeWorktree`, `deleteTaskBranch`, and any `worktree prune`; (b) one mutex per run, held for the whole of `mergeTask`, `prepareMergeWorktree` and `pushRun`. Other methods take no lock (they touch only one task worktree, which has a single owner).

## 4. Argv catalog (exact)

Every row is the complete argv. `<…>` are values. `R` = `runBranch(runId)`; `TB` = task branch; `URL` = `remoteUrl(repo)`.

| Id | Step | argv | Success / notes |
| --- | --- | --- | --- |
| A1 | bare probe | `[...GIT,"-C",M,"rev-parse","--is-bare-repository"]` | exit 0 and stdout `true` |
| A2 | bare init | `[...GIT,"init","--bare","--initial-branch=main",M]` | after `mkdir -p dirname(M)` |
| A3 | remote url | `[...GIT,"-C",M,"remote","get-url","origin"]` | exit 2 when missing |
| A4 | remote add | `[...GIT,"-C",M,"remote","add","origin",URL]` | |
| A5 | remote retarget | `[...GIT,"-C",M,"remote","set-url","origin",URL]` | when A3 stdout differs from URL |
| A6 | drop default refspec | `[...GIT,"-C",M,"config","--unset-all","remote.origin.fetch"]` | exit 5 (key absent) is success. Keeps `refs/heads/*` out of any fetch |
| A7 | prune | `[...GIT,"-C",M,"worktree","prune"]` | |
| B1 | validate base | `[...GIT,"check-ref-format","refs/heads/<base>"]` | exit 0, and `<base>` matches `^[A-Za-z0-9._/-]+$`, not starting with `-` or `/` |
| B2 | fetch base | `[...GIT,"-C",M,"-c","credential.helper=","-c","credential.helper=!gh auth git-credential","-c","fetch.prune=false","-c","fetch.pruneTags=false","fetch","--no-tags","--no-write-fetch-head","origin","+refs/heads/<base>:refs/remotes/origin/<base>"]` | never `--prune`, never `--mirror`, never a wildcard refspec |
| B3 | resolve | `[...GIT,"-C",M,"rev-parse","--verify","refs/remotes/origin/<base>^{commit}"]` | stdout sha (40 hex) |
| C1 | run branch lookup | `[...GIT,"-C",M,"rev-parse","--verify","--quiet","refs/heads/<R>^{commit}"]` | exit 1 when missing |
| C2 | sha exists | `[...GIT,"-C",M,"cat-file","-e","<baseSha>^{commit}"]` | `baseSha` matches `^[0-9a-f]{40}$` |
| C3 | create run branch | `[...GIT,"-C",M,"update-ref","refs/heads/<R>","<baseSha>","0000000000000000000000000000000000000000"]` | the all-zero old value means "must not exist yet" (verified: second call fails with `reference already exists`) |
| C4 | merge worktree add | `[...GIT,"-C",M,"worktree","add","--quiet",MW,"<R>"]` | existing branch, no `-b` |
| D1 | branch exists | `[...GIT,"-C",M,"show-ref","--verify","--quiet","refs/heads/<TB>"]` | exit 1 when missing |
| D2 | task worktree, new branch | `[...GIT,"-C",M,"worktree","add","--quiet","--no-track","-b","<TB>",TW,"<fromRef>"]` | `fromRef` is a 40-hex sha or a ref matching `^orch/r-[0-9a-hjkmnp-tv-z]{6}/(run|t[1-9][0-9]*)$` |
| D3 | task worktree, existing branch | `[...GIT,"-C",M,"worktree","add","--quiet",TW,"<TB>"]` | |
| D4 | worktree branch check | `[...GIT,"-C",W,"symbolic-ref","--short","HEAD"]` | `W` is TW or MW; stdout equals the expected branch |
| D5 | worktree valid | `[...GIT,"-C",W,"rev-parse","--git-common-dir"]` | exit 0 and stdout resolves to `M` |
| E1 | dirty check | `[...GIT,"-C",TW,"status","--porcelain=v1","-z","--untracked-files=normal"]` | empty stdout means clean |
| E2 | merge base | `[...GIT,"-C",TW,"merge-base","HEAD","<R>"]` | stdout sha |
| E3 | scope diff | `[...GIT,"-C",TW,"-c","core.quotepath=false","diff","--name-only","-z","--no-renames","<mb>..HEAD"]` | split on `\0`, drop empties, sort ascending (byte order), unique. `--no-renames` so a rename lists both the old and the new path (verified) |
| E4 | name-status since | `[...GIT,"-C",TW,"-c","core.quotepath=false","diff","--name-status","-z","--no-renames","<sinceSha>..HEAD"]` | for `diffStatusSince` (QA new-file rule) |
| E5 | empty tree diff | `[...GIT,"-C",TW,"diff","--quiet","<mb>..HEAD"]` | exit 0 means identical trees |
| F1 | merge in progress | `[...GIT,"-C",TW,"rev-parse","-q","--verify","MERGE_HEAD"]` | exit 0 means yes |
| F2 | unmerged paths | `[...GIT,"-C",TW,"ls-files","-u","-z"]` | each record `<mode> <sha> <stage>\t<path>`; unique paths |
| F3 | stage all | `[...GIT,"-C",TW,"add","-A"]` | `.orch/` and `.claude/` are excluded by `info/exclude` |
| F4 | final commit | `[...GIT,"-C",TW,...ID,"commit","--no-verify","--no-gpg-sign","-m","<message>"]` plus `"--allow-empty"` only when section 5.7 says so | |
| F5 | head | `[...GIT,"-C",TW,"rev-parse","HEAD"]` | |
| H1 | merge head sha | `[...GIT,"-C",MW,"rev-parse","HEAD"]` | |
| H2 | ancestor | `[...GIT,"-C",M,"merge-base","--is-ancestor","<a>","<b>"]` | exit 0 true, exit 1 false, anything else `GitError` |
| H3 | merge | `[...GIT,"-C",MW,...ID,"merge","--no-ff","--no-edit","-m","Merge <TB>","<TB>"]` | |
| H4 | unmerged after merge | `[...GIT,"-C",MW,"diff","--name-only","--diff-filter=U","-z"]` | |
| H5 | abort merge | `[...GIT,"-C",MW,"merge","--abort"]` | |
| H6 | rollback | `[...GIT,"-C",MW,"reset","--hard","<pre>"]` | clears merge state too |
| H7 | clean untracked | `[...GIT,"-C",MW,"clean","-fdq"]` | no `-x`: ignored caches survive |
| H8 | fast test | `fastTest` argv as given, `cwd = MW`, `env = buildAgentEnv(no config dir)` | |
| P1 | push run branch | `[...GIT,"-C",M,"-c","credential.helper=","-c","credential.helper=!gh auth git-credential","push","--no-verify","origin","refs/heads/<R>:refs/heads/<R>"]` | no `+`, no `--force`, no `--force-with-lease`. The empty `credential.helper=` first clears any inherited helper list |
| P2 | delete remote branch | `[...GIT,"-C",M,"-c","credential.helper=","-c","credential.helper=!gh auth git-credential","push","--no-verify","origin","--delete","<branch>"]` | `<branch>` must match `^orch/r-[0-9a-hjkmnp-tv-z]{6}/(run|t[1-9][0-9]*)$` |
| W1 | worktree remove | `[...GIT,"-C",M,"worktree","remove","--force",W]` | |
| W2 | branch delete | `[...GIT,"-C",M,"branch","-D","<TB>"]` | |
| W3 | worktree list | `[...GIT,"-C",M,"worktree","list","--porcelain"]` | for `cleanupRun` |
| G1 | gh auth | `["gh","auth","status","--hostname","github.com"]` | exit 0 means logged in |
| G2 | pr list | `["gh","pr","list","--repo","<repo>","--head","<R>","--state","all","--json","url,state","--limit","20"]` | stdout JSON array |
| G3 | pr create | `["gh","pr","create","--repo","<repo>","--base","<base_branch>","--head","<R>","--title","<title>","--body","<body>","--draft"]` | stdout last line is the PR url |

The `GitOps` interface (return types included) is defined in `ports.ts`; `addPlanWorktree` argv is stated in 5.4b.

Rule for `-c`: the `ID` block is placed after `-C <dir>` and before the subcommand, exactly as shown. The commit message is one argv element (no shell). `gh` calls use `buildOrchEnv`, `cwd = home`, `maxOutputBytes` 1048576. The `gh` flags are the documented `--repo`, `--base`, `--head`, `--title`, `--body`, `--draft`, `--state`, `--json`, `--limit` (not run in the foundation experiments; the integration suite fakes `gh` with a script on PATH).

## 5. Method algorithms

All methods validate their inputs first (ids by the patterns in `enums.ts`, shas by `^[0-9a-f]{40}$`, branches as stated) and throw `GitError` kind `invalid_input` on mismatch. Every command is retried per section 7 when its error is retryable.

**5.1 `ensureBare(repo)`.** Under the mirror mutex: (1) A1; if it fails and `M` exists, `fs.rm(M,{recursive:true,force:true})` (an unreadable directory has no refs: a valid repo never fails A1), then `mkdir -p dirname(M)` and A2; fault `ensureBare.afterInit`. (2) A3; missing: A4; different: A5; fault `ensureBare.afterRemote`. (3) A6. (4) Read `M/info/exclude` (missing is empty), add each of `.orch/` and `.claude/` that is not already a full line, write `M/info/exclude.tmp` then `fs.rename` over `M/info/exclude`. (5) A7.

**5.2 `fetchBase(repo, base)`.** B1, then B2 (network, retryable), fault `fetch.afterFetch`, then B3. Returns `{sha}`. Never touches `refs/heads/*`.

**5.3 `createRunBranch(runId, baseSha)`.** Mirror from `getRunInfo`. C2. C1: missing means C3 (fault `runBranch.afterUpdateRef`); present and equal to `baseSha` means nothing; present and `H2(baseSha, tip)` true means nothing (a crashed or resumed run keeps its progress); otherwise `GitError` kind `run_branch_diverged`. Then `prepareMergeWorktree(runId)` (5.4).

**5.4 `prepareMergeWorktree(runId)` (additive method).** If `MW` exists: D5 and D4 (branch is `R`) both succeed: done. Otherwise A7, `fs.rm(MW,{recursive:true,force:true})` if it exists, C4.

**5.4b `addPlanWorktree(runId, fromRef)` (additive).** Under the mirror mutex: A7; if `PW` (`work/<runId>/plan`) exists and D5 succeeds return `{path: PW}`; else remove a bad directory and run `[...GIT,"-C",M,"worktree","add","--quiet","--detach",PW,"<fromRef>"]` (`fromRef` a 40-hex sha or `refs/remotes/origin/<base>`). Returns `{path: PW}`.

**5.5 `addWorktree(taskId, branch, fromRef)`.** `branch` must equal `taskBranch(taskId)`. Under the mirror mutex: A7. If `TW` exists: D5 ok and D4 equals `branch` means return `{path: TW}`; D5 ok and D4 differs means `GitError` `worktree_branch_mismatch`; D5 fails means `fs.rm(TW,{recursive:true,force:true})` then A7. D1: branch exists means D3, else D2 (`fromRef` required to resolve with `rev-parse --verify <fromRef>^{commit}`; failure is `ref_missing`). Fault `worktree.afterAdd`. Verify D4. Return `{path: TW}`. The engine records `base_sha` by calling `resolveRef(runId, fromRef)` before this call.

**5.6 `diffNames(taskId)`.** E1: non-empty means `GitError` `dirty_worktree` (the engine must `finalCommit` first). E2 (exit 1 means `no_merge_base`), E3, then E3b (`git log -z --diff-filter=A --name-only --no-renames --format=%x01%s <mb>..HEAD`). Paths added by a commit whose subject matches `qa: add tests for t<n>` are removed from the list: they are QA's files, not the builder's, so a QA test that turns the merge red can be fixed or deleted by the next builder attempt without failing the scope check. Returns the sorted unique list. After the conflict-resolution merge (decision B7) the merge base is the run tip, so the list shows only the task's own changes.

**5.7 `finalCommit(taskId, message, allowEmpty)`.** `message` non-empty, at most 2000 chars, no NUL. (1) F1: merge in progress means list F2 unmerged paths; for each, read the file and if it matches `/^(<{7}|>{7})( |$)/m` throw `unresolved_conflict` (payload: the paths). (2) F3; fault `finalCommit.afterAdd`. (3) E1 status and F1: clean and no merge in progress means no commit is needed. (4) E2 mb. If a commit is needed: F4. If no commit is needed, `allowEmpty` is true, and `HEAD == mb`: F4 with `--allow-empty` (so the merge has something to bring in). Fault `finalCommit.afterCommit`. (5) F5 gives `sha`; E5 gives `empty` (exit 0 true, exit 1 false). Returns `{sha, empty}`. Re-running after a crash is safe: a clean tree skips the commit and `empty` is computed from trees, not from "did we commit".

**5.8 `checkpointCommit(taskId)`.** F2: unmerged paths exist means return `{sha:null}` (a half-resolved merge is left untouched for the next session). F3; fault `checkpoint.afterAdd`; E1 clean and no merge in progress means `{sha:null}`. Else F4 with message exactly `checkpoint: limit hit` and F5. Returns `{sha}`.

**5.9 Merge, push, PR.** Sections 6 and 8 below. `pushRun(runId)`: P1 (network, retryable; `push_rejected` is not); fault `push.afterPush`. `deleteRemoteBranch(branch)`: validate, derive `runId`, P2; stderr matching `/remote ref does not exist/i` counts as success. `isAncestor(a, b, runId?)`: each of `a`, `b` is a 40-hex sha or a ref name; names of the form `orch/<runId>/...` (or `refs/heads/orch/<runId>/...`) locate the mirror; when neither argument names a run and `runId` is not given, throw `invalid_input` ("cannot locate repository"). Runs H2. `findPr(runId)`: G2; parse JSON; pick the first element with `state === "OPEN"`, else the first with `state === "MERGED"`, else `null`; return `{url}`. `createPr(runId, title, body)`: `findPr` first (existing means return it, fault `pr.afterCreate` not hit); G3; on stderr matching `/Draft pull requests are not supported/i` repeat G3 without `--draft`; on stderr matching `/already exists/i` return `findPr`; the url is the last non-empty stdout line matching `^https://\S+/pull/\d+$` (else `GitError` `unknown`); fault `pr.afterCreate`. `title` max 256 chars, `body` max 60000 chars (longer is truncated with a final line `...(truncated)`). `removeWorktree(taskId)`: under the mirror mutex, if `TW` exists W1, on failure `fs.rm(TW,{recursive:true,force:true})`; fault `removeWorktree.afterRemove`; A7. `deleteTaskBranch(taskId)` (additive): D1 missing means done, else W2. `cleanupRun(runId)` (additive): W3, W1 for each worktree under `runWorkDir(runId)`, `fs.rm(runWorkDir)`, A7; branches and remote refs are kept. `resolveRef(runId, ref)` (additive): `rev-parse --verify <ref>^{commit}` in `M`. `diffStatusSince(taskId, sinceSha)` (additive): E4, returns `Array<{status: string; path: string}>` from the NUL-separated `status\0path\0` pairs. `ghAuthStatus()` (additive): G1, returns `{ok: exitCode===0, message: first 300 chars of stderr or stdout}`.

**5.10 Commit message formats.** Final commit message (chosen by the engine, recommended): `<taskId>: <task title>` (first line at most 100 chars), no trailer, no attribution. Checkpoint: exactly `checkpoint: limit hit`. Merge commit: `Merge orch/<runId>/t<n>`. Identity for every commit: settings `git_user_name` and `git_user_email` through `-c`, so author and committer are equal.

## 6. Merge queue (decision B7), `mergeTask(runId, taskBranch, fastTest)`

```ts
export type MergeResult =
  | { kind: 'merged'; sha: string }
  | { kind: 'conflict'; files: string[] }
  | { kind: 'red'; output: string };
```
Journal file `runs/<runId>/merge-journal.json`, written as `merge-journal.json.tmp` then renamed. Two shapes: `{"v":1,"phase":"merging","task_branch":"<TB>","pre":"<sha>","started_at":<ms>}` and `{"v":1,"phase":"done","task_branch":"<TB>","pre":"<sha>","sha":"<sha>","finished_at":<ms>}`.

Run under the per-run mutex. Validate `taskBranch` against `^orch/<runId>/t[1-9][0-9]*$` and that the branch exists (`rev-parse --verify refs/heads/<TB>^{commit}`, else `ref_missing`). `fastTest` must be a non-empty array of strings (else `invalid_input`).

1. `prepareMergeWorktree(runId)`.
2. Journal recovery. Read the journal if present. `phase: "done"`: delete the file. `phase: "merging"` (a crash left an unknown state): let `tip` = H1. If `tip == pre` nothing to undo. Else if `H2(pre, tip)` is true run H6 with `pre` (this also clears an in-progress merge). Else throw `journal_inconsistent`. Then H7 and delete the journal. (A `done` journal is never rolled back; this is what protects an already recorded merge.)
3. `pre = H1`. If `H2(TB, pre)` is true: the task is already in the run branch (crash after merge, or an empty branch): return `{kind:'merged', sha: pre}` (no journal).
4. Write the `merging` journal with `pre`; fault `merge.afterJournal`.
5. H3. Fault `merge.afterMerge` (checked after the command returns, success or not).
   - Exit 0: continue at step 6.
   - Exit non-zero: run H4. If it lists paths: H5, verify H1 equals `pre` (else H6 with `pre`), H7, delete the journal, return `{kind:'conflict', files}` (paths sorted ascending). If it lists none: H5 (ignore failure), H6 with `pre`, H7, delete the journal, throw `GitError` kind `merge_failed` with the stderr tail.
6. Run H8 with `timeoutMs = deps.fastTestTimeoutMs ?? 600000`. A spawn rejection: H6 with `pre`, H7, delete the journal, rethrow as `GitError` kind `fast_test_spawn_failed`. Fault `merge.afterTest`. Green means `exitCode === 0 && !timedOut`.
7. Red: H6 with `pre`; fault `merge.afterReset`; H7; delete the journal; return `{kind:'red', output: tailOutput(combineOutput(stdout, stderr, timedOut ? ["[timed out after " + (timeoutMs/1000) + "s]"] : []))}`. The task then returns to `ready` and the attempt counter is incremented by the engine.
8. Green: H7 (clears artifacts the test created), `sha = H1`, write the `done` journal with `sha`; fault `merge.afterDoneJournal`; return `{kind:'merged', sha}`.

`pushRun` happens only at finish, never per merge. On `conflict` the engine sets `wait_reason = merge_conflict` and increments `conflict_rounds`; the next build session is told to run `git merge orch/<runId>/run` in its own worktree (prompt-spec section 6), the policy allows exactly that command, and `finalCommit` completes the merge: with `MERGE_HEAD` present `git commit` makes the two-parent merge commit. The scope diff afterwards shows only the task's own changes.

## 7. Error classification

```ts
export type GitErrorKind = 'network' | 'timeout' | 'lock_busy' | 'auth' | 'repo_not_found' | 'ref_missing' | 'push_rejected'
  | 'disk_full' | 'invalid_input' | 'dirty_worktree' | 'no_merge_base' | 'worktree_branch_mismatch' | 'run_branch_diverged'
  | 'journal_inconsistent' | 'unresolved_conflict' | 'merge_failed' | 'fast_test_spawn_failed' | 'spawn_failed' | 'unknown';
export class GitError extends Error { kind: GitErrorKind; retryable: boolean; argv: Argv; exitCode: number | null; stderrTail: string /* last 2000 chars */ }
```
`classifyGitError(result: ExecResult, argv): GitError | null` (null when `exitCode === 0`). First match wins, tested against `stderr` (case-insensitive), in this order:

| Order | Kind | Test | Retryable |
| --- | --- | --- | --- |
| 0 | `timeout` | `result.timedOut` | yes |
| 1 | `lock_busy` | `/Unable to create '.*\.lock': File exists\|Another git process seems to be running/` | yes |
| 2 | `auth` | `/Authentication failed\|could not read (Username\|Password)\|terminal prompts disabled\|Invalid username or password\|Permission denied \(publickey\)\|returned error: 40[13]\|HTTP/\d(\.\d)? 40[13]\|Support for password authentication was removed\|not logged in\|gh auth login/` | no |
| 3 | `repo_not_found` | `/Repository not found\|does not appear to be a git repository\|returned error: 404/` | no |
| 4 | `ref_missing` | `/couldn't find remote ref\|unknown revision\|bad revision\|not a valid object name\|Needed a single revision/` | no |
| 5 | `push_rejected` | `/\[rejected\]\|non-fast-forward\|GH006\|hook declined\|remote rejected/` | no |
| 6 | `disk_full` | `/No space left on device\|Disk quota exceeded/` | no |
| 7 | `network` | `/Could not resolve host\|Connection (timed out\|reset by peer\|refused)\|Failed to connect\|Operation timed out\|early EOF\|RPC failed\|remote end hung up\|returned error: 5\d\d\|HTTP/\d(\.\d)? 5\d\d\|Temporary failure in name resolution\|Network is unreachable\|SSL_ERROR\|GnuTLS recv error/` | yes |
| 8 | `unknown` | anything else | no |

Spawn rejection from `Exec.run` becomes `spawn_failed` (not retryable). Retry policy inside `createGitOps`: retryable kinds are retried with delays `[2000, 8000, 30000]` ms (4 attempts total) via `deps.sleep`; `lock_busy` first checks the lock path named in the message: if `fs.stat` mtime is older than 60 s, delete it before the retry (this orchestrator is the only git writer, so an old lock is a crash leftover); after exhaustion the `GitError` is thrown with `retryable: true` so the engine counts one `infra_attempt`. Non-retryable errors are thrown at once. The engine maps `auth` and `repo_not_found` to a run-level pause with a banner, and `push_rejected` to `needs_you`.

## 8. Idempotency and crash recovery (every step)

| Step | Re-run after a crash at any point | Notes |
| --- | --- | --- |
| A2 init | A1 fails on a half-made dir, which is removed and recreated; a valid repo is untouched | |
| A4/A5 remote | A3 first; add only if missing, set-url only if different | |
| A6 | exit 5 is success | |
| info/exclude write | tmp file then rename; adding lines that exist is a no-op | a crash leaves old or new file, never a partial one |
| B2 fetch | pure update of one tracking ref; repeat any time | unpushed `refs/heads/orch/*` are never touched |
| C3 run branch | zero old value; existing branch kept if at or ahead of `baseSha` | `runBranch.afterUpdateRef` crash then re-run: C1 finds it |
| C4 merge worktree | `prepareMergeWorktree` validates then recreates | |
| D2/D3 task worktree | A7 first, existing valid worktree on the right branch returned, invalid dir removed and recreated, existing branch reused with D3 | a crash between branch creation and worktree add leaves a branch with no worktree: D1 true, D3 |
| E3 diffNames | read-only | |
| F3/F4 final commit | clean tree skips the commit; `empty` is computed from trees | crash after add: next run commits; crash after commit: next run returns the same sha |
| checkpoint | same as final commit | |
| H3 merge | journal `merging` plus `pre` lets the next `mergeTask` roll back and redo; `H2` makes a completed merge return `merged` | |
| H6 rollback | `reset --hard pre` is idempotent | |
| `done` journal | removed at the start of the next call; never rolled back | |
| P1 push | same sha: `Everything up-to-date`, exit 0; diverged remote is `push_rejected` | |
| P2 delete | already gone counts as success | |
| G3 PR | `findPr` first; `already exists` falls back to `findPr` | |
| W1/W2 | missing dir or branch is success | |
| `cleanupRun` | repeatable | |

Startup reconcile (engine, using these methods): for every non-terminal run call `ensureBare`, `prepareMergeWorktree`, and for each task in `building`, `checking`, `qa`, `merging` call `addWorktree` (re-adopts the directory). A task in `merging` is re-submitted to `mergeTask`.

## 9. Pull request text

```ts
export function renderPrTitle(input: { ticket: string | null; goal: string }): string;
export function renderPrBody(input: { runId: RunId; goal: string; ticket: string | null; base_branch: string;
  tasks: Array<{ n: number; title: string; phase: string; state: TaskState }> }): string;
```
Title: `line` = first line of `goal`, trimmed; if longer than 72 chars keep the first 69 and append `...`; title = `ticket ? ticket + ": " + line : line`. Body (lines joined with `\n`, final newline, tasks sorted by `n`; in table cells `|` becomes `\|` and line breaks become a space; empty phase prints `-`):

```
## Summary

<goal, trimmed>

- Ticket: <ticket or none>
- Run: <runId>
- Base branch: <base_branch>

## Tasks

| # | Task | Phase | State |
| --- | --- | --- | --- |
| 1 | <title> | <phase or -> | <state> |

## How this was built

Each task was built by an agent in an isolated worktree, checked against its exit contract, reviewed by a separate QA profile, and merged into `orch/<runId>/run` after the fast test passed. Review the diff like any other pull request.
```
Example: `renderPrTitle({ticket:"ITT-123", goal:"Add health endpoint\nmore"})` = `ITT-123: Add health endpoint`. A 80-char goal without ticket gives its first 69 chars plus `...`. The body never contains attribution or trailer lines.

## 10. Integration tests (temp repos; `vitest`, real `git`, a local bare `origin.git` with `remoteUrl` overridden to `file://`)

Harness: `makeOrigin()` creates a bare origin with branch `main` holding `a.txt`, `src/x.ts`, `package.json`; `makeOps({fault, exec: spyExec})` builds `GitOps` with a temp `ORCH_HOME`; `gh` is a shell script on PATH that echoes fixed JSON; `crashAt(point)` makes `fault` throw `CrashSignal` once, after which a fresh `createGitOps` on the same `ORCH_HOME` is used (a restart).

1. `ensureBare` on an empty home creates a bare repo with remote `origin`, no `remote.origin.fetch`, and `info/exclude` with exactly `.orch/` and `.claude/`.
2. `ensureBare` twice changes nothing (same config, exclude has no duplicate lines).
3. Crash `ensureBare.afterInit`, restart, `ensureBare` succeeds; crash `ensureBare.afterRemote`, same.
4. `ensureBare` on a directory with garbage (no HEAD) removes it and recreates a valid bare repo.
5. `fetchBase` returns the sha of origin `main`; after origin advances, a second call returns the new sha.
6. `fetchBase` with a missing branch throws `ref_missing`; with `a b` or `-x` throws `invalid_input`.
7. An unpushed `refs/heads/orch/<runId>/t1` and `.../run` survive `fetchBase` (the spy asserts argv equals B2 exactly and contains no `--prune`).
8. `createRunBranch` creates `orch/<runId>/run` at the base sha and a merge worktree on it; crash `runBranch.afterUpdateRef`, restart, re-run succeeds; re-run when the branch is ahead of `baseSha` keeps it; when it is unrelated throws `run_branch_diverged`.
9. `addWorktree` creates branch and directory; running it twice returns the same path; crash `worktree.afterAdd` then re-run works; a pre-existing empty `TW` directory is removed and recreated; a worktree on another branch throws `worktree_branch_mismatch`.
10. Files written to `.orch/` and `.claude/` inside a worktree never appear in `git status` or in the final commit.
11. `finalCommit` with changes (a modified file, a new file, a deleted file, a rename) commits once; `diffNames` lists exactly `[old, new, ...]` with the rename listed as two paths, sorted.
12. `finalCommit` with no changes and `allowEmpty=false` returns `{empty:true}` and makes no commit; `diffNames` returns `[]`.
13. `finalCommit` with no changes and `allowEmpty=true` makes one empty commit exactly once (second call returns the same sha), `empty:true`; the later merge produces a merge commit.
14. Crash `finalCommit.afterAdd` then re-run commits; crash `finalCommit.afterCommit` then re-run returns the same sha and `empty:false`.
15. A repo with a `pre-commit` hook that exits 1 (committed `.githooks` plus `core.hooksPath` in the repo config): `finalCommit` still succeeds and the hook never ran.
16. `finalCommit` identity: the commit author and committer equal the settings values; no `Co-Authored-By`; the message equals the argument.
17. `checkpointCommit` on a dirty tree commits with message `checkpoint: limit hit` and returns the sha; on a clean tree returns `{sha:null}`; with a conflicted merge in progress returns `{sha:null}` and leaves files untouched; crash `checkpoint.afterAdd` then re-run commits.
18. `diffNames` on a dirty tree throws `dirty_worktree`.
19. `mergeTask` clean path: merge commit exists with two parents, fast test (a script that exits 0) ran in `MW`, result `merged` with the new tip; journal ends as `done`.
20. `mergeTask` conflict: two tasks edit the same line; second returns `{kind:'conflict', files:['src/x.ts']}`; `MW` HEAD equals `pre`, `git status` clean, no `MERGE_HEAD`, run branch tip unchanged.
21. Conflict resolution flow: after 20, in the second task worktree `git merge orch/<runId>/run` (run by the test) leaves markers; `finalCommit` with markers present throws `unresolved_conflict`; after the test edits the file clean, `finalCommit` makes a two-parent commit; `diffNames` lists only that task's files; `mergeTask` now returns `merged`.
22. `mergeTask` red: the fast test exits 1 printing 300 lines; result `red` with `output` holding the last 200 lines; run branch tip equals `pre`; untracked files created by the test are gone.
23. `mergeTask` fast test timeout: a script sleeping 5 s with `fastTestTimeoutMs: 1000` returns `red` whose output ends with `[timed out after 1s]`; the child process group is dead.
24. Crash `merge.afterJournal` (journal `merging`, nothing merged), restart, `mergeTask` merges normally. Crash `merge.afterMerge` (merge commit exists, test not run): restart, `mergeTask` rolls back to `pre` then redoes the merge and test and returns `merged`.
25. Crash `merge.afterTest` (green, not recorded): restart, rollback and redo gives `merged`. Crash `merge.afterReset` (red path): restart returns a clean state and the retry works.
26. Crash `merge.afterDoneJournal`: restart, `mergeTask` for the same branch returns `merged` via the ancestor shortcut; `mergeTask` for a different task first deletes the `done` journal and does NOT roll back the earlier merge.
27. `mergeTask` of a branch that is already an ancestor of the run tip returns `merged` without running the fast test (the spy sees no H3 or H8).
28. Journal says `merging` but the run tip is not a descendant of `pre`: `journal_inconsistent`.
29. `mergeTask` with `fastTest = []` throws `invalid_input` and changes nothing.
30. `isAncestor(sha, 'orch/<runId>/run')` true after merge, false before; with two bare shas and no `runId` throws `invalid_input`.
31. `pushRun` pushes the exact refspec (the spy asserts the P1 argv byte for byte, including `-c credential.helper=!gh auth git-credential`); origin has the branch at the run tip; a second call is a no-op; after the test advances the remote branch independently, `pushRun` throws `push_rejected` (non-retryable); crash `push.afterPush` then re-run succeeds.
32. `deleteRemoteBranch` removes the branch; deleting twice succeeds; `deleteRemoteBranch('main')` and `deleteRemoteBranch('orch/r-aaaaaa/../main')` throw `invalid_input` and nothing is run.
33. Agent-env push fails: an HTTP server in the test answers 401 with `WWW-Authenticate: Basic` to every request and records headers; the mirror's origin is set to it; `git push origin HEAD` run with `buildAgentEnv` output fails with `terminal prompts disabled` or `could not read Username`, and the server never saw an `Authorization` header. Same server with the orchestrator's push argv plus a test credential helper does receive an `Authorization` header.
34. `buildAgentEnv` and `buildOrchEnv` golden outputs (section 2) including that `GH_TOKEN`, `SSH_AUTH_SOCK` and unknown variables are absent from the agent env and `GH_TOKEN` is present in the orchestrator env.
35. `createPr`: with a fake `gh` that prints a PR url, argv equals G3 with `--draft`; a fake that fails once with `Draft pull requests are not supported` is retried without `--draft`; when G2 returns an OPEN PR `createPr` returns it without calling G3; crash `pr.afterCreate` then `createPr` again returns the existing PR via `findPr`.
36. `findPr` returns `null` for `[]`, for only CLOSED PRs, and the OPEN one when several exist.
37. `removeWorktree` removes the directory, leaves the branch, is repeatable, and works when the directory was deleted by hand; `deleteTaskBranch` then removes the branch; crash `removeWorktree.afterRemove` then re-run is fine.
38. Lock handling: a stale `index.lock` older than 60 s in the mirror is removed and the command succeeds; a fresh one makes the command retry with the injected sleep (assert delays `[2000,8000,30000]`) and finally throw `lock_busy` with `retryable:true`.
39. `classifyGitError` table test: one fixture stderr per row of section 7, including that a network message is retryable and an `auth` message is not.
40. `renderPrBody` and `renderPrTitle` golden outputs (section 9), including `|` escaping and an empty phase.

## 11. Trust boundary (v1)

The agent and exit-check subprocesses run as the same OS user. Nulling git config, prompts and `SSH_AUTH_SOCK` stops a plain `git push`, but repo test code could read the macOS Keychain, call `gh` with its own stored credentials, or push to a `file://` remote. Use v1 only on repositories you trust (decisions B4, B5).
