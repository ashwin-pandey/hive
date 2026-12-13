import type { ExitContract } from '@orch/core/types';
import { argv0Problems } from './argv0-problems';
import { scopeProblems } from './scope-problems';
import { checkShapeProblems } from './check-shape-problems';
import { pathArgProblems } from './path-arg-problems';

/**
 * Runs semantic rules S1 to S7 over an exit contract and returns all problems in rule order
 * (S1/S2, S3/S4, S5/S6, S7). `[]` means the contract is valid. Pure; no sorting or de-duplication.
 */
export function validateContractSemantics(
  contract: ExitContract,
  ctx: { baseFiles: ReadonlySet<string>; earlierCreates: ReadonlySet<string> },
): string[] {
  return [
    ...argv0Problems(contract),
    ...scopeProblems(contract),
    ...checkShapeProblems(contract),
    ...pathArgProblems(contract, ctx),
  ];
}
