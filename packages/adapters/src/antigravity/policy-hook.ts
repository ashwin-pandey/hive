import { join } from 'node:path';
import type { RunRequest } from '@orch/core/ports';

const SAFE_PATH = /^[A-Za-z0-9_@%+=,./~ -]+$/;

/**
 * Where the pieces of the Antigravity policy live. Antigravity reads $HOME/.gemini/antigravity-cli/hooks.json
 * and HOME is the account folder, so everything stays inside it. The engine writes these files before the
 * session starts (see engine/src/install-provider-policy.ts); this module only describes them.
 */
export function policyPaths(accountConfigDir: string): { hookScript: string; policyDir: string; hooksJson: string; hooksDir: string } {
  return {
    hookScript: join(accountConfigDir, '.hive', 'agy-policy-hook.mjs'),
    policyDir: join(accountConfigDir, '.hive', 'policy'),
    hooksJson: join(accountConfigDir, '.gemini', 'antigravity-cli', 'hooks.json'),
    hooksDir: join(accountConfigDir, '.gemini', 'antigravity-cli'),
  };
}

/**
 * Name of a session's policy file: the first 24 hex characters of the SHA-256 of the real path of the
 * workspace. The hook computes the same value from the working directory Antigravity reports.
 */
export const POLICY_KEY_LENGTH = 24;

/** hooks.json: one PreToolUse hook for every tool. If node itself fails, the shell fallback still answers deny. */
export function renderHooksJson(nodePath: string, accountConfigDir: string): string {
  const p = policyPaths(accountConfigDir);
  for (const path of [nodePath, p.hookScript, p.policyDir]) {
    if (!SAFE_PATH.test(path)) throw new Error('unsafe path in policy hook setup: ' + path);
  }
  const command = `"${nodePath}" "${p.hookScript}" "${p.policyDir}" || printf '%s' '{"decision":"deny","reason":"Hive policy hook failed"}'`;
  return JSON.stringify({ 'hive-policy': { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command, timeout: 10 }] }] } }, null, 2);
}

/** The per-session allow and deny lists the hook reads. */
export function renderPolicyFile(policy: Pick<RunRequest['policy'], 'allowedTools' | 'disallowedTools'>): string {
  return JSON.stringify({ allow: policy.allowedTools, deny: policy.disallowedTools });
}
