import type { Argv, ExitContract } from '@orch/core/types';

/** Exit contract of the fix task added after a failed final check (engine-spec.md section 15.3). */
export function buildFixContract(fastTest: Argv, smokeTest?: Argv): ExitContract {
  return {
    scope: { allow: ['**'], deny: ['.github/**', '.orch/**', '.claude/**', '.git/**'] },
    protected: [],
    creates: [],
    allow_empty: false,
    checks: [
      { id: 'fast_test', label: 'Repository tests', argv: fastTest, expect: { exit: 0 }, timeout_s: 900 },
      ...(smokeTest ? [{ id: 'smoke', label: 'Smoke test', argv: smokeTest, expect: { exit: 0 }, timeout_s: 900 }] : []),
    ],
  };
}
