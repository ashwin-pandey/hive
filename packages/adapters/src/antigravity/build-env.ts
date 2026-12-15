import type { ClaudeAdapterConfig, RunRequest } from '@orch/core/ports';
import { ENV_OVERRIDE_PATTERN } from '../constants';

/**
 * The complete environment of the `agy` child process. Nothing is inherited.
 * HOME is the account's own folder: Antigravity keeps its login and settings under
 * ~/.gemini, so each Hive account is a separate login.
 */
export function buildEnv(req: RunRequest, cfg: Pick<ClaudeAdapterConfig, 'path' | 'user'>): Record<string, string> {
  for (const key of Object.keys(req.env)) {
    if (!ENV_OVERRIDE_PATTERN.test(key)) throw new Error('bad_env: ' + key);
  }
  const env: Record<string, string> = {
    PATH: cfg.path,
    HOME: req.accountConfigDir,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '/usr/bin/false',
    NO_COLOR: '1',
  };
  if (cfg.user !== undefined && cfg.user !== '') {
    env.USER = cfg.user;
    env.LOGNAME = cfg.user;
  }
  if (req.gitIdentity) {
    env.GIT_AUTHOR_NAME = req.gitIdentity.name;
    env.GIT_COMMITTER_NAME = req.gitIdentity.name;
    env.GIT_AUTHOR_EMAIL = req.gitIdentity.email;
    env.GIT_COMMITTER_EMAIL = req.gitIdentity.email;
  }
  return { ...env, ...req.env };
}
