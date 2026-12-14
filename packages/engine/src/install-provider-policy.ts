import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { HOOK_SCRIPT } from '@orch/adapters/antigravity/hook-script';
import { POLICY_KEY_LENGTH, policyPaths, renderHooksJson, renderPolicyFile } from '@orch/adapters/antigravity/policy-hook';
import { RULES_FILE, denyPrefixes, renderRules } from '@orch/adapters/codex/rules';
import type { Provider } from '@orch/core/enums';
import type { Fs, RunRequest } from '@orch/core/ports';

function realOrSame(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** Name of the session's policy file for Antigravity: see policyPaths in the adapter. */
export function antigravityPolicyKey(workdir: string): string {
  return createHash('sha256').update(realOrSame(workdir)).digest('hex').slice(0, POLICY_KEY_LENGTH);
}

/**
 * Installs the provider-specific permission policy right before a session starts.
 *  - Claude Code reads its policy from the settings file the engine already writes (nothing to do here).
 *  - Antigravity: a PreToolUse hook (script, hooks.json in the account folder) plus this session's allow and deny lists.
 *  - Codex: a rules file that forbids the denied command prefixes; the sandbox does the rest.
 * Throws when a file cannot be written: the session then fails to start instead of running without its policy.
 */
export async function installProviderPolicy(fs: Fs, provider: Provider, req: RunRequest): Promise<void> {
  if (provider === 'antigravity') {
    const p = policyPaths(req.accountConfigDir);
    await fs.mkdir(p.policyDir, { recursive: true });
    await fs.mkdir(p.hooksDir, { recursive: true });
    await fs.writeFile(p.hookScript, HOOK_SCRIPT);
    await fs.writeFile(p.hooksJson, renderHooksJson(process.execPath, req.accountConfigDir));
    await fs.writeFile(join(p.policyDir, antigravityPolicyKey(req.workdir) + '.json'), renderPolicyFile(req.policy));
  } else if (provider === 'codex') {
    await fs.mkdir(join(req.accountConfigDir, 'rules'), { recursive: true });
    await fs.writeFile(join(req.accountConfigDir, RULES_FILE), renderRules(denyPrefixes(req.policy.disallowedTools)));
  }
}

/** Removes the per-session policy file of Antigravity after the session ended. Best effort. */
export async function removeProviderPolicy(fs: Fs, provider: Provider, req: Pick<RunRequest, 'accountConfigDir' | 'workdir'>): Promise<void> {
  if (provider !== 'antigravity') return;
  try {
    await fs.rm(join(policyPaths(req.accountConfigDir).policyDir, antigravityPolicyKey(req.workdir) + '.json'), { force: true });
  } catch {
    // best effort
  }
}
