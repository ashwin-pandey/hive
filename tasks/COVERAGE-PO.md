# Coverage: group PO (packages/policy)

| Export or spec behavior | Card |
| --- | --- |
| `PolicyError`, `PolicyErrorCode` (policy-error.ts) | PO-100 |
| `preset-strict.json` as data: typed constant `STRICT_PRESET` (strict-preset.ts, equals the JSON file) | PO-101 |
| `expandBraces` (policy-spec step 3: flat groups, max 3 groups, max 32 results, order, `unsupported_glob` cases) | PO-102 |
| `checkGlob` (step 2: `unsafe_glob` and `unsupported_glob` rules; golden 07) | PO-103 |
| `globToRegExp` (zero-dependency glob matcher used for reserved paths and rule P3; golden 12) | PO-104 |
| `validatePolicyInputs` (step 1: `unknown_preset`, `invalid_role`, `invalid_id`, planner null rules; golden 18, 19) | PO-105 |
| `bashPatternMatches` (deny-entry matching rule of step 6 (c)) | PO-106 |
| `buildCheckPattern` (step 6: safe args, never-allow argv0, deny shadowing, 300 limit; golden 04, 05, 06, 15, 16, 17) | PO-107 |
| `buildAllowList` (step 4: reads, builder scope edits, QA_TEST_GLOBS, output, git reads, merge command, `reserved_glob`; golden 01, 02, 03, 08, 09, 11, 12) | PO-108 |
| `buildDenyList` (step 5: static denies, scope.deny, protected, rule P3, qa protected; golden 01b, 10, 14, 20) | PO-109 |
| `createPolicyOps` -> `PolicyOps.generatePolicy` (steps 1-8 assembly, dedupe, settingsPath, home trailing slashes, planner `plan.settings.json`, all 21 golden files, determinism) | PO-110 |
| `buildPolicyFlags` (spec section 3 last paragraph: fixed flags, `--settings`, variadic tool lists) | PO-111 |
| `writePolicyFile` (mkdir, tmp write, rename; error propagation) | PO-112 |

Not covered by a card:
- `selfTest` (policy-spec section 7): needs a real `claude` binary and is skipped in CI; it is not in the COMPONENTS.md export list. Belongs to an adapters or integration card.
- `PLANNER_CONTRACT`: the spec says this port does not use it.
