# Coverage: usage (US)

Source: `foundation/COMPONENTS.md` (usage), `foundation/usage-spec.md`, `foundation/scheduler-spec.md` section 4. Audit result: every export is already covered by US-100..US-107; no new US cards were needed.

| Export or behavior | Card | Notes |
| --- | --- | --- |
| `parseLimitLine` (internal single-line parser used by `parseLimitMessage`) | US-100 | fixture `until` single-line cases |
| `parseLimitMessage` (usage-spec section 1) | US-101 | all 35 `until` cases incl. multi-line and legacy epoch form |
| `computeLimitUntil` (section 2) | US-102 | 35 `until` cases with parsed input, strictly-after rule, tz offset, grid property test, `TZ=Asia/Kolkata` run |
| `parseRateWindow` (internal, section 4) | US-103 | |
| `parseRateLimitEvent` (section 4) | US-104 | all 13 `rate` cases and the real `ok.stream.jsonl` event, worst-status rule |
| `sessionsInWindow` (section 5; scheduler-spec section 4 twin) | US-105 | 5 `window` cases, strict `>` boundary |
| `resolveLimitUntil` (section 3, reference helper) | US-106 | 5 `resolve` cases |
| `createUsageOps` bundle (`UsageOps` in `ports.ts`) | US-107 | exactly five methods, wiring identity |
| Types `ParsedLimit`, `RateLimitInfo`, `SessionWindowRow`, `RateWindow` | none (seeded in `packages/core/src/ports.ts`) | no card edits them |
| Section 7 tests: fixture cases, real fixture line, property test | US-101, US-102, US-104 | |
| Section 7: runs under `TZ=UTC` and `TZ=America/New_York` | partial | US-102 test runs `Asia/Kolkata` and uses the explicit `tzOffsetMinutes` argument for the 0 and -300 cases; separate per-TZ test runs are left to integration |
