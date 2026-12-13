# Brief for task-card writers (read fully before writing)

You write TASK CARDS and TEST FILES so that Claude Haiku can build one small piece of a TypeScript project per card, headless, with no ability to ask questions or get permissions. If a card forces a guess, the card is wrong. You decide everything yourself while writing; the finished card contains no open decision.

## Read first, in this order
1. `/Users/ashwinpandey/Ashwin/orchestrator-plan/00-v1-decisions.md` (authoritative v1 decisions).
2. `01-conventions.md` (card format, size limits, how the runner executes a card, id prefixes, package names, section 9).
3. `foundation/COMPONENTS.md` (per package: exported functions, defining specs, fixtures, reference implementations, allowed dependencies), `foundation/ports.ts`, `foundation/types.ts`, `foundation/enums.ts`, `foundation/seed-map.json` (where every foundation file lands in the repo), `foundation/CONSISTENCY.md`.
4. The spec files and fixtures for YOUR packages (named in COMPONENTS.md), including the executable reference implementations in `foundation/lib/` and the golden and example files.
5. `tools/lint-cards.mjs` (the rules your cards must pass) and `tools/run-card.mjs` (how cards run).
6. `/Users/ashwinpandey/Ashwin/orchestrator-plan/review-sonnet.md` section 2 (which components are risky) and section 4 (sizing rules).

## What to produce
Cards go in `/Users/ashwinpandey/Ashwin/orchestrator-plan/tasks/<ID>.md` (one file per card, file name = id). Test files go in `/Users/ashwinpandey/Ashwin/orchestrator-plan/tests/<repo-relative path>` (mirror of the future repo; see section 9 of the conventions). Write ONLY your own prefixes' cards and their tests. Do not edit foundation files, tools, or other writers' files. If you find a defect in a foundation file, append one line to `tasks/FIX-REQUESTS.md` (file, problem, proposed fix) and work around it consistently with the foundation as written.

## Coverage rule
Every exported function, class and behavior listed for your packages in COMPONENTS.md must be covered by at least one card. Split anything larger than the size limits into several cards with dependencies. Cover error paths and edge cases that the specs list, using the specs' own worked examples as test data. At the end, produce `tasks/COVERAGE-<yourGroup>.md`: a table mapping each exported function or spec behavior to the card id that builds it (a validator may check this).

## Card rules (the linter enforces most)
- One behavior behind one exported function or class per card. At most 3 files in `allow_edit` (implementation), at most 2 in `test_files`, at most about 150 changed lines of implementation. Card at most 220 lines.
- Ids: `<PREFIX>-<3 digits>`, starting at your range's first number, no gaps required.
- `deps`: own-group card ids, plus only `F-001` and the package skeleton card of the package you edit (`F-002` contract, `F-003` core, `F-004` store, `F-005` git, `F-006` exit, `F-007` policy, `F-008` memory, `F-009` usage, `F-010` adapters, `F-011` engine, `F-012` api, `F-013` web). Never depend on another group's non-F cards (integration cards come later).
- `exit` commands are argv arrays that run through `pnpm`: the card's test file (`["pnpm","--filter","@orch/<pkg>","exec","vitest","run","<path relative to the package>"]`), then `["pnpm","--filter","@orch/<pkg>","typecheck"]` and `["pnpm","--filter","@orch/<pkg>","lint"]`.
- `readonly` lists every seeded or earlier file the card relies on (types, ports, enums, fixtures). `allow_edit` lists only files this card creates or edits. No two cards in the plan may edit the same file unless one depends on the other. If a function needs adding to an existing file, make a later card depend on the earlier one.
- `model`: `haiku` by default. Use `sonnet` for: git command executors (anything that spawns git or gh), the exit-check runner, the engine tick and startup reconcile, the session manager (spawn, kill), the SSE endpoint, the console's event reducer, and any card whose logic is concurrency, process control, security or transactions. When a reference implementation exists in `foundation/lib/`, a card to PORT it to TypeScript against the golden and example files is `haiku`.
- Body sections exactly as the template: Goal, Read first, Files, Interface (exact TypeScript signatures to export), Behavior (numbered, testable rules, spec text COPIED IN, never "see section X"), Examples (at least 3 as `input -> output`, including an edge and an error case), Do not, If blocked.
- Tests: written by you, in TypeScript for Vitest, deterministic, no network, no real clock or randomness (inject fakes from `ports.ts`), exact expected values from the foundation examples and goldens. Read fixture and golden files through the repo-relative paths from `seed-map.json`. Tests must fail before the implementation exists, and must pass for a correct implementation, so write them carefully and keep each under about 150 lines. Import the implementation by the path the card's `allow_edit` names (for example `../../src/scheduler/pick-profile`). Where the reference implementation in `foundation/lib/` can be run with Node, use it to compute and double-check your expected values.
- Syntax-check every test file you write with `node --check <file>` where Node accepts TypeScript, or by careful review; say which in your final message.
- Never use shell strings in `exit`. Never ask Haiku to run anything except `pnpm` scripts, `git status` and `git diff`. Never ask it to install packages, commit, or use the network.
- Do not use jargon the builder cannot resolve from the card itself or from a file named in `Read first`.

## Validate before you finish
Run from `/Users/ashwinpandey/Ashwin/orchestrator-plan`:
`node tools/lint-cards.mjs tasks --prefix=<YOUR,PREFIXES> --ignore-missing-deps=F`
Fix every problem it reports (other groups' cards may not exist yet; the flags tolerate that). Aim for zero problems.

## Final message (under 250 words)
Card count by prefix, how many are `sonnet`, the lint result, test syntax-check method, any foundation defects you put in FIX-REQUESTS.md, and anything you could not cover with the reason.
