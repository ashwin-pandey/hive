import type { ExitOps, ExitOpsDeps } from '@orch/core/ports';
import { scopeCheck } from './scope-check';
import { protectedCheck } from './protected-check';
import { emptyDiffCheck } from './empty-diff-check';
import { qaScopeCheck } from './qa-scope-check';
import { classifyQa } from './classify-qa';
import { createRunContract } from './create-run-contract';
import { createRunFinalCheck } from './create-run-final-check';

/** Assembles the seven exit operations. Creates no process and reads nothing; every member works when destructured. */
export function createExitOps(deps: ExitOpsDeps): ExitOps {
  return {
    scopeCheck,
    protectedCheck,
    emptyDiffCheck,
    runContract: createRunContract(deps),
    runFinalCheck: createRunFinalCheck(deps),
    classifyQa,
    qaScopeCheck,
  };
}
