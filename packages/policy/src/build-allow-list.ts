import type { Role } from '@orch/core/enums';
import type { ExitContract } from '@orch/core/types';
import { QA_TEST_GLOBS } from '@orch/core/ports';
import { PolicyError } from './policy-error';
import { PERMISSION_GROUPS, STRICT_PRESET, type PermissionSettings } from './strict-preset';
import { expandBraces } from './expand-braces';
import { checkGlob } from './check-glob';
import { globToRegExp } from './glob-to-reg-exp';

/**
 * Builds the allow rules of a policy for one role (check commands are added elsewhere).
 * Returns a new array; duplicates are kept. Pure.
 */
export function buildAllowList(contract: ExitContract | null, role: Role, runId: string, preset: string = 'strict', settings?: PermissionSettings): string[] {
  const allow: string[] = [...STRICT_PRESET.read_allow];

  if (role === 'builder') {
    if (contract === null) throw new PolicyError('invalid_id', 'contract');
    for (const g of contract.scope.allow) {
      checkGlob(g);
      for (const e of expandBraces(g)) {
        const re = globToRegExp(e);
        // A reserved path hit by an allow glob is tolerated only when scope.deny covers it (deny wins in the deny list).
        const denyRes = contract.scope.deny.flatMap((d) => expandBraces(d)).map((d) => globToRegExp(d));
        if (STRICT_PRESET.reserved_probe_paths.some((p) => re.test(p) && !denyRes.some((d) => d.test(p)))) {
          throw new PolicyError('reserved_glob', g);
        }
        allow.push(`Edit(${e})`);
      }
    }
  } else if (role === 'qa') {
    for (const g of QA_TEST_GLOBS) allow.push(`Edit(${g})`);
  }

  if (role === 'builder' || role === 'qa') {
    allow.push(...STRICT_PRESET.output_allow, ...STRICT_PRESET.git_read_allow);
  }

  if (preset === 'standard' && (role === 'builder' || role === 'qa')) {
    const off = new Set(settings?.disabled_groups ?? []);
    for (const g of PERMISSION_GROUPS) if (!off.has(g.id)) allow.push(...g.rules);
    allow.push(...(settings?.custom ?? []));
  }

  if (role === 'builder') {
    allow.push(STRICT_PRESET.builder_merge_allow.replace('{runId}', runId));
  }

  return allow;
}
