import type { PolicyOps } from '@orch/core/ports';

/** Recording fake of the policy port. Returns a fixed, passing policy. */
export interface FakePolicy extends PolicyOps {
  calls: Array<{ method: string; args: unknown[] }>;
}

export function createFakePolicy(home: string = '/home/orch'): FakePolicy {
  const calls: FakePolicy['calls'] = [];
  return {
    calls,
    generatePolicy(contract, preset, runId, taskId, role) {
      calls.push({ method: 'generatePolicy', args: [contract, preset, runId, taskId, role] });
      return {
        allowedTools: ['Read'],
        disallowedTools: [],
        settingsPath: `${home}/runs/${runId}/policy/${taskId ?? 'plan'}.settings.json`,
        settingsJson: { permissions: { allow: [], deny: [] } },
      };
    },
  };
}
