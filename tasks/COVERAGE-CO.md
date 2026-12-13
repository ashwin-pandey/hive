# Coverage: core (CO)

Source: `foundation/COMPONENTS.md` (core), `scheduler-spec.md`, `prompt-spec.md`, `engine-spec.md` 4.1, `git-spec.md` sections 0, 2.

| Export or behavior | Card |
| --- | --- |
| `generateId` | CO-100 |
| `isValidId` | CO-101 |
| `makeTaskId`, `makePlanId` | CO-102 |
| `runIdOf`, `nOf` | CO-103 |
| `runBranch`, `taskBranch` | CO-104 |
| `makeOrchPaths` | CO-105 |
| `buildOrchEnv` | CO-106 |
| `buildAgentEnv` | CO-107 |
| `tailOutput` | CO-108 |
| `combineOutput` | CO-109 |
| `compileGlobs` | CO-110 |
| `detectCycles` | CO-111 |
| `unknownDeps` | CO-112 |
| `topoWaves` | CO-113 |
| `readyTasks` | CO-114 |
| `globsOverlap` | CO-115 |
| `overlapCheck`, `SHARED_FILES` | CO-116 |
| `countSessionsInWindow` | CO-117 |
| `accountParkedUntil` (park rules of `pickProfile`, scheduler-spec s5 stage 3) | CO-118 |
| `pickProfile` | CO-119 |
| `computeBudget` | CO-120 |
| `budgetCheck` | CO-121 |
| `extendDeadlines` | CO-122 |
| parsePlaceholderTable, PlaceholderRow (prompt-spec s3) | CO-130 |
| splitTemplate (prompt-spec s2) | CO-131 |
| placeholdersOf (prompt-spec s2 rule 3, s4 rule 2) | CO-132 |
| normalizeValue (prompt-spec s4 rule 3) | CO-133 |
| truncateValue, TRUNCATION_MARKER (prompt-spec s4 rule 4) | CO-134 |
| renderPrompt, PromptData (prompt-spec s4; 6 golden files) | CO-135 |
| createPromptOps (ports PromptOps; takes PromptData, see FIX-REQUESTS) | CO-136 |
| detectTestCommand, NO_TEST_ERROR (prompt-spec s5, 17 cases) | CO-137 |
| mergeConflictInstruction (prompt-spec s6 rule 6) | CO-138 |
| extractFencedJson (engine-spec planner output) | CO-139 |
| evalGuard, all 13 guards (engine-spec 4.1) | CO-140 |
| selectTransition (engine-spec 4.1) and transitions.json machine data checks (caps, task and run key rows) | CO-141 |
| `enums.ts`, `types.ts`, `ports.ts`, `config.*`, `transitions.json` content | none: seeded files, no card edits them (transitions data is checked by CO-141) |
