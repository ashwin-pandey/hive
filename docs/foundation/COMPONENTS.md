# Components: what each repo package exports, where its behavior is specified, what its tests and cards may read

All signatures are in `ports.ts` (`packages/core/src/ports.ts`) unless a file is named. "Specs" are in `docs/foundation/` after seeding. Fixtures and golden files are copied by `seed-map.json`; `reference/` files (from `foundation/lib/`) are executable specs, never shipped code. Import direction: `contract <- core <- store, git, exit, policy, memory, usage, adapters <- engine <- api`; `web` imports contract types only. Allowed dependencies come from `dependencies.md`. Global dev dependencies for all: typescript, vitest, eslint, typescript-eslint, @types/node.

## contract (`packages/contract`)
- Exports: generated TypeScript types from `openapi.json` (openapi-typescript at build); no hand-written functions.
- Specs: `openapi.json`, `errors.json`, `events.schema.json`, `auth-spec.md`, `sse-spec.md`, `schemas/*.json` (contract, plan, result, verdict, session-event, fake-step, adapter-expected).
- Fixtures: `schemas/examples/*.json` (valid and invalid cases for contract, plan, result, verdict, events), `schemas/examples/repo-files.json`.
- Reference: `reference/mini-jsonschema.mjs` (the JSON-Schema subset the validators use).
- Dependencies: runtime zod; dev openapi-typescript; workspace none.

## core (`packages/core`)
- Exports: `enums.ts` (all enums, id patterns, `ID_ALPHABET`), `types.ts`, `ports.ts` (Clock, Rng, Fs, Exec, Logger, Config, OrchPaths, `QA_TEST_GLOBS`, all Ops interfaces, Db/Reads/Tx, EngineApi).
  Functions: `makeOrchPaths`, `runBranch`, `taskBranch`, `runIdOf`, `nOf`, `buildOrchEnv`, `buildAgentEnv`, `compileGlobs`, `combineOutput`, `tailOutput`, `evalGuard`, `selectTransition`, `detectCycles`, `unknownDeps`, `topoWaves`, `readyTasks`, `globsOverlap`, `overlapCheck`, `countSessionsInWindow`, `pickProfile`, `computeBudget`, `budgetCheck`, `extendDeadlines`, `generateId`, `renderPrompt` (`createPromptOps`), `detectTestCommand`, `mergeConflictInstruction`, `extractFencedJson`, `transitions.json` data.
- Specs: `scheduler-spec.md`, `prompt-spec.md`, `git-spec.md` sections 0 and 2 (paths and environments), `exit-spec.md` section 6 (output helpers), `engine-spec.md` section 4.1 (guards), `transitions.json`, `config.schema.json`, `config.defaults.json`.
- Fixtures and golden: `prompts/*.md`, `prompts/examples/*` (rendered goldens, detect-test-command cases), scheduler and git-spec worked examples (in the specs), `config.defaults.json`.
- Reference: `reference/render-prompt.mjs`, `reference/detect-test-command.mjs`, `reference/qa-test-globs.mjs`.
- Dependencies: runtime picomatch, zod; workspace contract; Node built-ins none (no fs, child_process, crypto, Date.now, Math.random).

## store (`packages/store`)
- Exports: `createDb(path): Db` implementing `Db`, `Reads`, `Tx` of `ports.ts` (synchronous, better-sqlite3; `tx` = BEGIN IMMEDIATE, rejects a returned Promise); migrations `001_init.sql`; repositories one file per table.
- Specs: `schema.sql`, `engine-spec.md` sections 3 and 4 (transactions, compare-and-set, `afterCommit`), `types.ts` (row shapes; JSON columns parsed), `00-v1-decisions.md` B8.
- Fixtures: `validate-schema.mjs` insert/CHECK cases are the test model (`schema.sql` rejects bad enums, ids, branch names, event deletes).
- Reference: none.
- Dependencies: runtime better-sqlite3, zod; workspace contract, core; Node `node:fs`, `node:path`.

## git (`packages/git`)
- Exports: `createGitOps(deps: GitOpsDeps): GitOps`, `GitError`, `classifyGitError`, `renderPrTitle`, `renderPrBody`, one pure argv builder per row of the git-spec argv catalog.
- Specs: `git-spec.md` (all), `00-v1-decisions.md` B1, B3, B4, B7.
- Fixtures: the 40 integration tests listed in git-spec section 10 (temp repos, local bare origin, fake `gh` script); golden env outputs in git-spec section 2; PR text goldens in section 9.
- Reference: none (algorithms are exact in the spec).
- Dependencies: runtime none; workspace contract, core; Node `node:path`, `node:child_process` and `node:fs` only in `exec/`.

## exit (`packages/exit`)
- Exports: `createExitOps(deps: ExitOpsDeps): ExitOps` (`scopeCheck`, `protectedCheck`, `emptyDiffCheck`, `runContract`, `runFinalCheck`, `classifyQa`, `qaScopeCheck`), `normalizeContract`, `normalizeVerdict`, `validateContractSemantics`, `ContractError`, `VerdictError`.
- Specs: `exit-spec.md` (all), `schemas/contract.schema.json`, `schemas/verdict.schema.json`, `schemas/result.schema.json`, `00-v1-decisions.md` B6, B7.
- Fixtures and golden: `schemas/examples/contract-*.json`, `verdict-*.json`, `result-*.json`, `plan-*.json`, worked examples in exit-spec section 9; `validate-exit.mjs`.
- Reference: `reference/mini-jsonschema.mjs`, `reference/policy-reference.mjs` (glob semantics shared with policy).
- Dependencies: runtime picomatch, zod; workspace contract, core; Node `node:path`, `node:fs`.

## policy (`packages/policy`)
- Exports: `createPolicyOps(deps: {home}): PolicyOps` (`generatePolicy`), `buildPolicyFlags`, `writePolicyFile`, `expandBraces`, `PolicyError`, `preset-strict.json`.
- Specs: `policy-spec.md`, `preset-strict.json`, `00-v1-decisions.md` B4, B5, M11.
- Golden: `policy-golden/*.json` (21 cases, 8+ adversarial), run by `validate-exit.mjs` against the reference.
- Reference: `reference/policy-reference.mjs` (generatePolicy over zero-dependency globs), `reference/qa-test-globs.mjs`.
- Dependencies: runtime zod; workspace contract, core; Node `node:path`.

## memory (`packages/memory`)
- Exports: `createMemoryOps(deps: MemoryOpsDeps): MemoryOps` (`sanitizeNote`, `appendNotes`, `readSlice`, `listNotes`), `parseNotes`, `NOTE_LINE`, `MEMORY_BLOCK_LABEL`, `MEMORY_BLOCK_OPEN`, `MEMORY_BLOCK_CLOSE`.
- Specs: `memory-spec.md`.
- Fixtures: `fixtures/memory-cases.json` (sanitize cases), worked examples in memory-spec section 6.
- Reference: `reference/sanitize-note-reference.mjs`.
- Dependencies: runtime none; workspace contract, core; Node `node:path`.

## usage (`packages/usage`)
- Exports: `createUsageOps(): UsageOps` (`parseLimitMessage`, `computeLimitUntil`, `parseRateLimitEvent`, `sessionsInWindow`, `resolveLimitUntil`), types `ParsedLimit`, `RateLimitInfo`, `SessionWindowRow`.
- Specs: `usage-spec.md`, `scheduler-spec.md` section 4.
- Fixtures: `fixtures/limit-messages.json` (35 + 13 + 5 + 5 cases), `fixtures/claude/ok.stream.jsonl` (real rate_limit_event).
- Reference: `reference/usage-reference.mjs`.
- Dependencies: runtime zod; workspace contract, core; Node none.

## adapters (`packages/adapters`)
- Exports: `createClaudeAdapter(cfg, deps): AgentAdapter`, `createFakeAdapter(cfg, deps): AgentAdapter`, `buildArgv`, `buildEnv`, `normalizeLine`, `classifyOutcome`, session event types.
- Specs: `adapter-spec.md`, `schemas/session-event.schema.json`, `schemas/fake-step.schema.json`, `schemas/adapter-expected.schema.json`, `spike-findings.md`, `00-v1-decisions.md` E.
- Fixtures and golden: `fixtures/claude/*.stream.jsonl`, `*.expected.json`, `*.stderr`, `ok.result.json`, `argv.golden.json`; `fake-scenarios/*.jsonl` and `fake-scenarios/expected.json`.
- Reference: `reference/claude-reference.mjs` (events, summary, argv, env, classification, fake step interpreter).
- Dependencies: runtime zod; workspace contract, core, policy (types only for `Policy`); Node `node:child_process`, `node:path`, `node:readline`. It may not import `usage`: the engine passes `limit_message`.

## engine (`packages/engine`)
- Exports: `createEngine(deps: EngineDeps): EngineApi`, `applyTaskEvent`, `applyRunEvent`, `applySessionEvent`, tick, reconcile, shutdown, session manager, jobs (checks, merge, final check), controls, `prompts/*` templates, `prompts/universal-default.md`.
- Specs: `engine-spec.md` (all), `transitions.json`, `scheduler-spec.md`, `adapter-spec.md` sections 7 and 8, `prompt-spec.md`, `events.schema.json`, `00-v1-decisions.md` B, C, E.
- Fixtures: the 18 scenarios in engine-spec section 19, `fake-scenarios/*`, `prompts/examples/*`.
- Reference: `reference/render-prompt.mjs`, `reference/claude-reference.mjs` (fake step semantics).
- Dependencies: runtime none; workspace contract, core, store, git, exit, policy, memory, usage, adapters; Node `node:fs`, `node:path`, `node:child_process`, `node:os`, `node:crypto`.

## api (`apps/api`, `@orch/api`)
- Exports: Fastify app factory (routes per `openapi.json` operationId), auth hooks (`orch_token` cookie, `X-Orch-Token`, Host and Origin checks), SSE endpoint, idempotency for `POST /runs`, problem+json errors. Uses `EngineApi` (approvePlan, rejectPlan, pauseRun, resumeRun, cancelRun, cancelTask, skipTask, retryTask, openPullRequest, githubStatus, listMemoryNotes, readSessionLogTail, kick) and `Db` (`Reads` paging methods; `Tx` for run creation, plan edits, accounts, profiles, settings, repo policy).
- Specs: `openapi.json`, `errors.json`, `auth-spec.md`, `sse-spec.md`, `events.schema.json`, `config.schema.json` (`limits.*`, `server.*`).
- Fixtures: `schemas/examples/events-*.json`, `web-fixtures/*.json` (response bodies validated against the OpenAPI schemas).
- Reference: `reference/mini-jsonschema.mjs`.
- Dependencies: runtime fastify, @fastify/cookie, @fastify/static, zod; workspace contract, core, store, engine; Node `node:crypto`, `node:path`, `node:fs`, `node:http`.

## web (`apps/web`, `@orch/web`)
- Exports: React console: API client, SSE connection and replay (`connect.ts`), event reducer, screens and components named in `web-spec.md`.
- Specs: `web-spec.md` (state shape, reducer table, components and test ids, golden reducer example), `sse-spec.md`, `openapi.json`, `brand/` assets.
- Fixtures: `web-fixtures/empty.json`, `running.json`, `needs-you.json`, `limit-banner.json`, `plan-review.json`.
- Reference: none.
- Dependencies: runtime react, react-dom; dev vite, @vitejs/plugin-react, @testing-library/react, @testing-library/user-event, jsdom, @types/react, @types/react-dom, openapi-typescript; workspace contract (types only); Node none.
