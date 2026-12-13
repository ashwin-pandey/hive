import type { Policy } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';
import { STRICT_PRESET } from './strict-preset';

/**
 * Builds the CLI flags for the agent process from a policy: the preset's fixed flags,
 * then --settings, then both tool lists as variadic values. Pure; returns a new array.
 */
export function buildPolicyFlags(policy: Policy): Argv {
  return [
    ...STRICT_PRESET.cli.fixed_flags,
    '--settings',
    policy.settingsPath,
    '--allowedTools',
    ...policy.allowedTools,
    '--disallowedTools',
    ...policy.disallowedTools,
  ];
}
