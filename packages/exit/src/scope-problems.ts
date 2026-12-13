import type { ExitContract } from '@orch/core/types';
import { compileGlobs } from '@orch/core/compile-globs';

// Reserved paths the orchestrator probes, in priority order. An allow glob that reaches any of them is refused.
const PROBE_PATHS = ['.orch/probe', '.git/config', '.claude/settings.json'];

/**
 * Returns the scope problems of an exit contract (rules S3 and S4). Pure; `[]` when nothing is wrong.
 * S3: an allow glob must not match a reserved probe path (one problem per offending glob).
 * S4: every `creates` path must be matched by scope.allow and must not be matched by scope.deny.
 * S3 problems are listed before S4 problems.
 */
export function scopeProblems(contract: ExitContract): string[] {
  const problems: string[] = [];

  for (const glob of contract.scope.allow) {
    const matches = compileGlobs([glob]);
    const probe = PROBE_PATHS.find((p) => matches(p));
    if (probe !== undefined) {
      problems.push(`S3 scope: allow glob "${glob}" matches reserved path ${probe}`);
    }
  }

  const allowed = compileGlobs(contract.scope.allow);
  const denied = compileGlobs(contract.scope.deny);
  for (const path of contract.creates) {
    if (!allowed(path)) {
      problems.push(`S4 scope: creates path "${path}" is not matched by scope.allow`);
    } else if (denied(path)) {
      problems.push(`S4 scope: creates path "${path}" is matched by scope.deny`);
    }
  }

  return problems;
}
