import type { Policy, PolicyOps } from '@orch/core/ports';
import { validatePolicyInputs } from './validate-policy-inputs';
import { buildAllowList } from './build-allow-list';
import { buildDenyList } from './build-deny-list';
import { buildCheckPattern } from './build-check-pattern';
import { allowedBashCommands, STANDARD_EXTRA_DENY, type PermissionSettings } from './strict-preset';

export function createPolicyOps(deps: { home: string; permissions?: () => PermissionSettings }): PolicyOps {
  const home = deps.home.replace(/\/+$/, '');

  return {
    allowedCommands: (preset) => allowedBashCommands(preset, deps.permissions?.()),
    generatePolicy(contract, preset, runId, taskId, role): Policy {
      const stem = validatePolicyInputs(contract, preset, runId, taskId, role);
      const allow = buildAllowList(contract, role, runId, preset, deps.permissions?.());
      const deny = [...new Set(buildDenyList(contract, role))];
      if (preset === 'standard' && (role === 'builder' || role === 'qa') && deps.permissions?.().disabled_groups.includes('run_scripts') === true) deny.push(...STANDARD_EXTRA_DENY);

      if ((role === 'builder' || role === 'qa') && contract !== null) {
        for (const check of contract.checks) {
          const pattern = buildCheckPattern(check.argv, deny);
          if (pattern !== null) allow.push(pattern);
        }
      }

      const allowedTools = [...new Set(allow)];
      return {
        allowedTools,
        disallowedTools: deny,
        settingsPath: home + '/runs/' + runId + '/policy/' + stem + '.settings.json',
        settingsJson: { permissions: { allow: [...allowedTools], deny: [...deny] } },
      };
    },
  };
}
