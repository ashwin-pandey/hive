# Coverage: git package (GI cards)

Cards GI-100 and GI-116 to GI-146 are new; GI-101 to GI-115 existed (their dependency on GI-100 was removed because each argv file spells out its own `GIT` array). Executor cards use core helpers (`makeOrchPaths`, `buildOrchEnv`, `buildAgentEnv`, `runBranch`, `taskBranch`, `runIdOf`, `isValidId`, `tailOutput`, `combineOutput`) that are built by the CO cards; the integration plan must run CO-103 to CO-109 before GI-124 and later.

## Exports of `packages/git` (COMPONENTS.md)

| Export | Card |
| --- | --- |
| `GitError`, `GitErrorKind` | GI-100 |
| `classifyGitError` | GI-116 |
| `renderPrTitle` | GI-117 |
| `renderPrBody` | GI-118 |
| `createGitOps` | GI-146 |
| `GitContext`, `createGitContext` (internal) | GI-124 |
| `runGit` (internal) | GI-125 |
| `retryGit`, `removeStaleLock`, `createKeyedMutex` (internal) | GI-123, GI-122 |
| validators (`validateRepo`, `validateSha`, `validateBaseName`, `parseOrchBranch`, `validateCommitMessage`, `validateRefName`, `validateTaskFromRef`, `validatePlanFromRef`) | GI-119, GI-120, GI-121 |
| GitOps methods: `ensureBare` GI-128, `fetchBase` GI-129, `createRunBranch` GI-131, `prepareMergeWorktree` and `addPlanWorktree` GI-130, `addWorktree` GI-132, `removeWorktree` and `deleteTaskBranch` GI-133, `cleanupRun` and `resolveRef` GI-134, `diffNames` and `diffStatusSince` GI-135, `finalCommit` GI-136, `checkpointCommit` GI-137, `mergeTask` GI-140 (journal helpers GI-138, recovery GI-139), `pushRun` and `deleteRemoteBranch` GI-141, `isAncestor` GI-142, `findPr` GI-143, `createPr` GI-144, `ghAuthStatus` GI-145 | as listed |
| `probeWorktree`, `verifyRef` (internal) | GI-127 |

## Argv catalog rows (git-spec section 4)

| Rows | Card |
| --- | --- |
| A1, A2, A3 | GI-101 |
| A4, A5, A6 | GI-102 |
| A7, B1, B2 | GI-103 |
| B3, C1, C2 | GI-104 |
| C3, C4, D1 | GI-105 |
| D2, D3, 5.4b plan worktree | GI-106 |
| D4, D5, E1 | GI-107 |
| E2, E3, E4 | GI-108 |
| E5, F1, F2 | GI-109 |
| F3, F4, F5 and H1 | GI-110 |
| H2, H3, H4 | GI-111 |
| H5, H6, H7 | GI-112 |
| P1, P2, W1 | GI-113 |
| W2, W3, G1 | GI-114 |
| G2, G3 | GI-115 |
| R1 (additive, `rev-parse --verify <ref>^{commit}`) | GI-126 |
| H8 fast test (argv as given, direct `Exec` call) | GI-140 |

## Spec section 10, integration tests 1 to 40

"Unit" means covered by a card test with a scripted fake `Exec` and in-memory `Fs` (exact argv, fault points, journal contents, error kinds). "IN" means the real-git part (temp repos, local bare origin, fake `gh` script, real process groups) is deferred to the integration cards.

| # | Behavior | Card (unit) | Deferred to IN |
| --- | --- | --- | --- |
| 1 | `ensureBare` creates bare repo, remote, no fetch refspec, exclude lines | GI-128 | real repo config check |
| 2 | `ensureBare` twice changes nothing | GI-128 | real repo |
| 3 | crash `afterInit` / `afterRemote`, restart | GI-128 | real restart |
| 4 | garbage directory removed and recreated | GI-128 | real repo |
| 5 | `fetchBase` returns sha; advances after origin moves | GI-129 | origin advance |
| 6 | missing branch `ref_missing`; `a b` and `-x` `invalid_input` | GI-129 | |
| 7 | unpushed `orch/*` branches survive; B2 argv has no `--prune` | GI-129, GI-103 | real refs |
| 8 | `createRunBranch` create, crash, keep when ahead, diverged | GI-131 | real repo |
| 9 | `addWorktree` idempotent, crash, empty dir, wrong branch | GI-132 | real worktrees |
| 10 | `.orch/` and `.claude/` never in status or commit | GI-128 (exclude file) | real `git status` |
| 11 | `finalCommit` modify, add, delete, rename; `diffNames` | GI-136, GI-135 | real rename |
| 12 | no changes, `allowEmpty=false` | GI-136 | |
| 13 | no changes, `allowEmpty=true`: one empty commit | GI-136 | second call same sha, merge commit |
| 14 | crash `finalCommit.afterAdd` / `afterCommit` | GI-136 | real restart |
| 15 | `pre-commit` hook never runs | GI-110 (`--no-verify`, hooksPath argv) | real hook |
| 16 | identity and message of the commit | GI-136, GI-110 | real `git log` |
| 17 | `checkpointCommit` cases | GI-137 | real conflicted merge |
| 18 | `diffNames` on dirty tree | GI-135 | |
| 19 | `mergeTask` clean path, journal `done` | GI-140 | two-parent commit |
| 20 | `mergeTask` conflict leaves clean state | GI-140 | real conflict |
| 21 | conflict resolution flow | GI-136, GI-135, GI-140 | full flow |
| 22 | red: last 200 lines, state restored | GI-140 | untracked cleanup |
| 23 | fast test timeout | GI-140 | process group dead |
| 24 | crash `afterJournal`, `afterMerge` and restart | GI-140, GI-139 | real restart |
| 25 | crash `afterTest`, `afterReset` | GI-140, GI-139 | real restart |
| 26 | crash `afterDoneJournal` | GI-140, GI-139 (done journal never rolled back) | real restart |
| 27 | already-ancestor shortcut | GI-140 | |
| 28 | `journal_inconsistent` | GI-139 | |
| 29 | `fastTest=[]` is `invalid_input` | GI-140 | |
| 30 | `isAncestor` | GI-142 | real shas |
| 31 | `pushRun` exact argv, rejected, crash | GI-141, GI-113 | real origin |
| 32 | `deleteRemoteBranch` | GI-141 | real origin |
| 33 | agent-env push fails against a 401 server | | all (real git and HTTP server) |
| 34 | env goldens | CO-106, CO-107 (core), GI-124 | |
| 35 | `createPr` flows | GI-144 | fake `gh` script |
| 36 | `findPr` | GI-143 | |
| 37 | `removeWorktree`, `deleteTaskBranch` | GI-133 | real directory |
| 38 | lock handling and backoff delays | GI-123, GI-125 | real stale lock |
| 39 | `classifyGitError` table | GI-116 | |
| 40 | `renderPrBody`, `renderPrTitle` goldens | GI-117, GI-118 | |

Not covered by GI cards: items 33 (needs a real HTTP server and real git) and the "real" column above; they belong to IN cards. Test helpers added for these cards: `tests/packages/git/test/helpers/route-exec.ts` and `harness.ts`.
