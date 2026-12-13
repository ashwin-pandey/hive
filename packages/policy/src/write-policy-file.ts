import { dirname } from 'node:path';
import type { Fs, Policy } from '@orch/core/ports';

/**
 * Writes policy.settingsJson to policy.settingsPath atomically:
 * mkdir the parent, write a `.tmp` sibling, then rename it over the target.
 * Errors from the port propagate unchanged and stop the sequence.
 */
export async function writePolicyFile(fs: Fs, policy: Policy): Promise<void> {
  await fs.mkdir(dirname(policy.settingsPath), { recursive: true });
  await fs.writeFile(policy.settingsPath + '.tmp', JSON.stringify(policy.settingsJson, null, 2) + '\n');
  await fs.rename(policy.settingsPath + '.tmp', policy.settingsPath);
}
