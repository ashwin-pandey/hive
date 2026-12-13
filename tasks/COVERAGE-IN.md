# Coverage: integration group (IN-100 to IN-132)

33 cards, 24 sonnet. Source: the "Not covered" notes of COVERAGE-AP, COVERAGE-EN, COVERAGE-GI, COVERAGE-EX, COVERAGE-PO, COVERAGE-WE, FIX-REQUESTS.md and 00-v1-decisions A.

Verification cards (IN-114 onward except IN-125, IN-113) have no new source: they run a prepared test file against the real packages and may fix the two implementation files named in the card; their guaranteed product is `docs/integration/<ID>.md`.

## Deferred items and the card that closes them

| Deferred item (source) | Card |
| --- | --- |
| git-spec 10 items 1-7: ensureBare, fetchBase (real repo, origin advance, refs survive, no --prune) | IN-116 |
| git-spec 10 items 8-10, 37: createRunBranch, addWorktree, .orch/.claude excluded, removeWorktree/deleteTaskBranch | IN-117 |
| git-spec 10 items 11-18: finalCommit, diffNames, hooks, identity, checkpointCommit (real rename, conflict) | IN-118 |
| git-spec 10 items 19-23, 27, 29: mergeTask clean, conflict flow, red, timeout and process group, ancestor shortcut, fastTest [] | IN-119 |
| git-spec 10 items 24-26, 28: merge crash recovery, done journal, journal_inconsistent | IN-120 |
| git-spec 10 items 30-32: isAncestor, pushRun exact argv, push_rejected, deleteRemoteBranch | IN-121 |
| git-spec 10 item 33: agent-env push against a 401 HTTP server (COVERAGE-GI) | IN-122 |
| git-spec 10 items 35, 36, 38: createPr/findPr with fake gh script, lock handling and delays | IN-123 |
| git-spec 10 items 34, 39, 40 (env goldens, classifyGitError, PR text) | already unit-covered: CO-106, CO-107, GI-116, GI-117, GI-118 |
| Real Exec / Fs for git (spawn, process group kill, truncation) (COVERAGE-EX not covered note) | IN-100, IN-101 |
| engine-spec 19 scenarios 1, 2 (parallel tasks, chain) with fake adapter, real git, real store | IN-126 |
| engine-spec 19 scenarios 3, 13, 15, 16 (check failure, infra, invalid result, permission) | IN-127 |
| engine-spec 19 scenarios 4, 10 (QA fail then pass, budget exhausted then resume) | IN-128 |
| engine-spec 19 scenarios 7, 17 (limit hit and resume, sleep gap) | IN-129 |
| engine-spec 19 scenarios 11a, 11b, 14 (cancel task, cancel run, final check fix round, PR once) | IN-130 |
| End-to-end harness (manual clock and timers, held sleeps, scenarios) | IN-125 |
| Crash and restart reconcile (scenarios 9, 12 rows R1, R2, R8; lock file) (COVERAGE-EN) | IN-124 |
| Scenario 8 (crash during merging): git part | IN-120; engine part EN-197, EN-177 |
| SSE happy path on a real socket (COVERAGE-AP): headers, frames, replay, bound, auth, disconnect, bye | IN-113 (client), IN-114 |
| OpenAPI YAML serving (00-v1-decisions A; COVERAGE-AP, FIX-REQUESTS) | IN-110 (route), IN-111 (registered), IN-115 (over a socket) |
| Wiring of apps/api to the engine and store, including wrapDbWithBroadcast on the shared Db (SSE broadcaster port gap) and the core graph functions (COVERAGE-AP) | IN-111 |
| Process entry: config, logger, ports, launch line, signals (COVERAGE-AP "startServer into a process entry") | IN-107, IN-105, IN-106, IN-112 |
| EngineDeps composition (git, exit, policy, memory, usage, prompts, adapters) and prompt data loading | IN-108, IN-109 |
| REST stack over a real socket: token, Host/Origin, headers, body limits, launch cookie | IN-115 |
| Web console build smoke test; built console served by the API | IN-131, IN-132 |
| selfTest of the claude adapter (COVERAGE-PO) | not built: needs a real claude binary |
| engine-spec 5.3 case (2) (COVERAGE-EN) | not built: no run-scoped tick step exists |

## Cards

| Card | Title | Model | Test file |
| --- | --- | --- | --- |
| IN-100 | createNodeExec: the real Exec port with process groups | sonnet | `test/exec/node-exec.test.ts` |
| IN-101 | createNodeFs: the real Fs port | haiku | `test/exec/node-fs.test.ts` |
| IN-102 | createNodeClock: the real Clock port | haiku | `test/node-ports/node-clock.test.ts` |
| IN-103 | createNodeRng: the real Rng port | haiku | `test/node-ports/node-rng.test.ts` |
| IN-104 | createNodeTimers: real timeouts and intervals | haiku | `test/node-ports/node-timers.test.ts` |
| IN-105 | createLogfmtLogger: the logfmt Logger port | haiku | `test/node-ports/logfmt-logger.test.ts` |
| IN-106 | createNodePorts: the bundle of real ports | haiku | `test/node-ports/create-node-ports.test.ts` |
| IN-107 | loadConfig: defaults, ORCH_HOME and config.json | haiku | `test/node-ports/load-config.test.ts` |
| IN-108 | loadPromptData: templates, placeholder table, universal default | haiku | `test/node-ports/load-prompt-data.test.ts` |
| IN-109 | composeEngineDeps: build EngineDeps from ports and ops | sonnet | `test/node-ports/compose-engine-deps.test.ts` |
| IN-110 | registerOpenApiRoute: GET /v1/openapi.yaml | haiku | `test/routes/openapi-route.test.ts` |
| IN-111 | createServices: wire store, engine, broadcaster and API | sonnet | `test/main/create-services.test.ts` |
| IN-112 | runMain and main.ts: the service process entry | sonnet | `test/main/run-main.test.ts` |
| IN-113 | SSE test client: parseSseFrames and openSse | sonnet | `test/integration/sse-client.test.ts` |
| IN-114 | SSE over a real socket | sonnet | `test/integration/sse-socket.test.ts` |
| IN-115 | REST stack and console files over a real socket | sonnet | `test/integration/http-socket.test.ts` |
| IN-116 | Real git: mirror creation and fetchBase | sonnet | `test/integration/mirror-fetch.test.ts` |
| IN-117 | Real git: run branch, worktrees, excluded dirs, removal | sonnet | `test/integration/branches-worktrees.test.ts` |
| IN-118 | Real git: finalCommit, diffNames and checkpointCommit | sonnet | `test/integration/commits.test.ts` |
| IN-119 | Real git: mergeTask clean, conflict, red, timeout | sonnet | `test/integration/merge.test.ts` |
| IN-120 | Real git: mergeTask crash recovery and journal | sonnet | `test/integration/merge-crash.test.ts` |
| IN-121 | Real git: isAncestor, pushRun, deleteRemoteBranch | sonnet | `test/integration/push-refs.test.ts` |
| IN-122 | Real git: agent environment cannot push | sonnet | `test/integration/agent-env-push.test.ts` |
| IN-123 | Real git: createPr, findPr and lock handling | sonnet | `test/integration/gh-and-locks.test.ts` |
| IN-124 | Crash and restart reconcile with real processes | sonnet | `test/integration/crash-restart.test.ts` |
| IN-125 | End-to-end world: real store, git, exit and fake adapter under a manual clock | sonnet | `test/e2e/world-smoke.test.ts` |
| IN-126 | End-to-end: parallel tasks and a dependency chain | sonnet | `test/e2e/happy-path.test.ts` |
| IN-127 | End-to-end: failing builds end in needs_you | sonnet | `test/e2e/failure-outcomes.test.ts` |
| IN-128 | End-to-end: QA failure and budget exhaustion | sonnet | `test/e2e/qa-and-budget.test.ts` |
| IN-129 | End-to-end: limit hit and laptop sleep | sonnet | `test/e2e/limits-and-gaps.test.ts` |
| IN-130 | End-to-end: cancel and final check with fix round | sonnet | `test/e2e/cancel-and-final.test.ts` |
| IN-131 | Console production build smoke test | sonnet | `test/integration/build-smoke.test.ts` |
| IN-132 | The built console served by the API over a real socket | sonnet | `test/integration/console-served.test.ts` |
