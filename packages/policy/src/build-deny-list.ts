import type { Role } from '@orch/core/enums';
import type { ExitContract } from '@orch/core/types';
import { PolicyError } from './policy-error';
import { STRICT_PRESET } from './strict-preset';
import { expandBraces } from './expand-braces';
import { checkGlob } from './check-glob';
import { globToRegExp } from './glob-to-reg-exp';

/**
 * Builds the deny rules of a policy for one role. Returns a NEW array in this order:
 * 1. static path denies;
 * 2. builder only: `Edit(e)` for each expansion of each `contract.scope.deny` glob;
 * 3. builder and qa: `Edit(e)` for each expansion of each `contract.protected` glob,
 *    skipping expansions that match a path in `contract.creates` (rule P3);
 * 4. static bash denies.
 * Planner gets only steps 1 and 4 and never reads the contract.
 * Duplicates are kept; the caller removes them. Throws PolicyError on unsafe or
 * unsupported globs, and PolicyError('invalid_id', 'contract') for builder/qa with a null contract.
 */
export function buildDenyList(contract: ExitContract | null, role: Role): string[] {
  const out: string[] = [...STRICT_PRESET.static_deny_paths];

  if (role === 'planner') {
    out.push(...STRICT_PRESET.static_deny_bash);
    return out;
  }

  if (contract === null) {
    throw new PolicyError('invalid_id', 'contract');
  }

  if (role === 'builder') {
    for (const g of contract.scope.deny) {
      checkGlob(g);
      for (const e of expandBraces(g)) {
        out.push(`Edit(${e})`);
      }
    }
  }

  for (const p of contract.protected) {
    checkGlob(p);
    for (const e of expandBraces(p)) {
      const re = globToRegExp(e);
      if (contract.creates.some((c) => re.test(c))) continue; // rule P3
      out.push(`Edit(${e})`);
    }
  }

  out.push(...STRICT_PRESET.static_deny_bash);
  return out;
}
