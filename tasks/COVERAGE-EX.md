# Coverage: exit package (`EX`)

Source: `foundation/COMPONENTS.md` (exit) and `foundation/exit-spec.md`. Tests: `tests/packages/exit/test/<name>.test.ts`. Every card is `haiku` except EX-116, EX-117, EX-118 (`sonnet`, exit-check runner).

| Exported function, class or spec behavior | Card | Test file |
| --- | --- | --- |
| `ContractError`, `VerdictError` (exit-spec 0, 1, 7) | EX-100 | errors |
| `type CheckResultInput` (exit-spec 0) | EX-100 | errors |
| list output with 50-line cap (helper for exit-spec 3 and 5) | EX-101 | format-path-list |
| reserved paths `.git`, `.git/*`, `.orch/*` (exit-spec 2.4) | EX-102 | is-reserved-path |
| `scopeCheck`, worked examples 1 to 9, order and cap rules (exit-spec 2, 3) | EX-103 | scope-check |
| `protectedCheck`, examples 10 to 12, `creates` exemption (exit-spec 2.6, 3) | EX-104 | protected-check |
| `emptyDiffCheck`, examples 13 to 15 (exit-spec 3, decision M6) | EX-105 | empty-diff-check |
| `qaScopeCheck`, example 33, `QA_TEST_GLOBS`, reserved paths (exit-spec 5) | EX-106 | qa-scope-check |
| `classifyQa`, examples 28 to 32, independence, high-finding rule (exit-spec 7) | EX-107 | classify-qa |
| `normalizeContract`, schema bounds, defaults, all `contract-*` examples (exit-spec 1) | EX-108 | normalize-contract |
| `normalizeVerdict`, truncation, all `verdict-*` examples (exit-spec 7) | EX-109 | normalize-verdict |
| semantic rules S1, S2 (`argv0Problems`; exit-spec 8, example 34) | EX-110 | argv0-problems |
| semantic rules S3, S4 (`scopeProblems`; exit-spec 8) | EX-111 | scope-problems |
| semantic rules S5, S6 (`checkShapeProblems`; exit-spec 8) | EX-112 | check-shape-problems |
| semantic rule S7 (`pathArgProblems`; exit-spec 8, example 35) | EX-113 | path-arg-problems |
| `validateContractSemantics` (exit-spec 8, examples 34, 35) | EX-114 | validate-contract-semantics |
| contract run classification, examples 16 to 24, marker rules (exit-spec 4 step 3 and 4) | EX-115 | classify-exec-result |
| one-command runner, row building, spawn failure, no retry, closed stdin (exit-spec 4 steps 1, 2, 5) | EX-116 | run-check-command |
| `runContract` via `createRunContract`: sequential, all checks run, env allow-list, cwd, timeouts (exit-spec 4) | EX-117 | create-run-contract |
| `runFinalCheck` via `createRunFinalCheck` (exit-spec 4, additive) | EX-118 | create-run-final-check |
| `createExitOps` (exit-spec 0) | EX-119 | create-exit-ops |

## Covered by other groups (not built here)
| Item | Group card |
| --- | --- |
| `combineOutput`, `tailOutput` (exit-spec 6, examples 25 to 27) | CO-109, CO-108 |
| `compileGlobs` (exit-spec 2.1, `core/src/compile-globs.ts`) | CO-110 |
| `buildAgentEnv` (used by the runner) | CO-107 |
| `PLANNER_CONTRACT` constant | not an exit export; the engine group defines it where it is used |
| Process-group kill on timeout and the 12 s orphan check (exit-spec 10) | belongs to the `Exec` implementation (git group); EX-117 tests the env and timeout values passed to `Exec` with a fake |
| `result.schema.json` validation of `.orch/out/result.json` | not listed as an exit export; engine/adapters group |

## Not covered
- A real child-process test for timeout and for `process.env` contents (exit-spec 10): it needs the real `Exec`, which lives in the git package and may not be imported by exit. The behavior is covered by fake-`Exec` tests (options and env equal `buildAgentEnv` output).
