# Coverage: adapters (AD)

Source: `foundation/COMPONENTS.md` (adapters), `foundation/adapter-spec.md`, `foundation/spike-findings.md`. Every exported function and spec behavior of the package is built by one of AD-100..AD-133. Tests were run against a scratch implementation (vitest, 240 tests, all green, stable over three runs, `tsc --strict` clean).

| Export or behavior | Card | Notes |
| --- | --- | --- |
| Constants (adapter-spec section 1) and `ENV_OVERRIDE_PATTERN` | AD-100 | values table copied into the card |
| `createClaudeAdapter` (section 2 factory; `probe`, `run`, `cancel`) | AD-128 | rejects bad requests before any spawn; reuses `ClaudeRun` |
| `createFakeAdapter` (section 8 factory) | AD-133 | pids `1000000 + n`, `ORCH_FAKE_SCENARIO`, `no_scenario`, `bad_scenario` |
| `buildArgv` (section 4, argv golden) | AD-112 | all three golden cases |
| `buildEnv` (section 4 environment, golden, `bad_env`) | AD-113 | forbids `GH_TOKEN` and friends |
| `normalizeLine` (section 3 event table) | AD-111 | the four recorded streams equal their `expected.json` events |
| `classifyOutcome` (section 7 rules R0a to R7) | AD-116 | fixture outcomes and the eight fake scenarios |
| Limit reset time rule (section 7) | AD-115 | `resolveLimitResetsAt` |
| Session event types, `StreamSummary`, `RunFinish`, `AgentRun`, `AgentAdapter` | none (seeded in `packages/core/src/ports.ts`) | no card edits them |
| `SummaryAccumulator` (named in the `normalizeLine` signature) | AD-107 | defined in the adapters package |
| Preview and text cuts (`PREVIEW_MAX`, ellipsis rule) | AD-101 | `truncate` |
| `tool_result` content preview (section 3) | AD-106 | `contentPreview` |
| `rate_limit` mapping, status rank, windows (section 3) | AD-102, AD-103, AD-104, AD-105 | `overageStatus` never used; inherited-key safe |
| Summary folding, denials, worst status, rejected reset (section 2 `StreamSummary`) | AD-108 | `ingestEvent` |
| Tokens and cost, fallback per message id (section 7 tokens) | AD-109 | `tokenSummary` |
| `StreamSummary` assembly | AD-110 | `finalizeSummary` |
| Request validation: env keys and `PROMPT_MAX_BYTES` (section 5 rule 1) | AD-114 | `validateRunRequest` |
| Stdout framing, CRLF, partial and oversize lines (section 6 rules 1 to 4) | AD-117 | split-at-every-offset property, 2 MiB line |
| Raw capture, 8 MiB cap, one `orch_marker`, write errors (section 6 rule 5) | AD-119 | |
| Stderr events and tail (section 6 rule 6) | AD-118 | fixtures `*.stderr` |
| Stdout processing: non-JSON lines, `onEvent` safety, 9 MiB test (section 6) | AD-120 | |
| Deadline poll and `setDeadlineMono` (section 5 rule 5) | AD-121 | |
| Process-group kill helper (section 5 rules 6 and 7) | AD-123 | refuses pid 0 and 1 |
| Spawn, stdin ignored, detached group, cancel, SIGKILL grace, close handling, orphan kill (section 5) | AD-124 | `ClaudeRun`; process tests with a node script standing in for `claude` (section 11 item 5) |
| Spawn-failure `RunFinish` | AD-122 | shared by both adapters |
| Probe: `claude --version` (section 9 step 1) | AD-125 | |
| Probe: outcome classification (section 9 steps 3 and 4) | AD-126 | |
| Probe: version check plus one-turn session (section 9 steps 1 to 4) | AD-127 | |
| Fake scenario parsing and schema (section 8, `fake-step.schema.json`) | AD-129 | all 8 shipped scenarios |
| Fake `${SESSION_ID}` / `${TASK_ID}` / `${RUN_ID}` substitution (section 8) | AD-130 | |
| Fake step interpreter: emit, write_file, sleep, exit, cancel, timeout (section 8) | AD-131 | |
| Fake run: `RunFinish`, deadline, cancel, summary (section 8) | AD-132 | |
| Test obligation 1 (argv and env goldens) | AD-112, AD-113 | |
| Test obligation 2 (`normalizeLine` over four fixtures, tokens) | AD-111 | |
| Test obligation 3 (outcomes of fixtures and fake scenarios) | AD-116 | |
| Test obligation 4 (framing, 2 MiB line, 9 MiB raw cap) | AD-117, AD-120 | |
| Test obligation 5 (stdin, SIGTERM ignored, grandchild, timeout, deadline gap) | AD-123, AD-124, AD-121 | |
| Outside this package (engine): reading `.orch/out/result.json` and `verdict.json` into `FileState`, deleting them before each spawn, building `limit_message` from `usage`, writing the policy settings file, applying `probe().rate` to the account | none | engine-spec sections 7, 8 and 11; the adapters package may not import `usage` |
