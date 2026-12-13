import type { AgentEnvInput } from './ports';

const FALLBACK_PATH = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'];

const COPIED_WHEN_DEFINED = ['HOME', 'USER', 'LOGNAME', 'TMPDIR'] as const;

const PASSTHROUGH_WHEN_DEFINED = [
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY',
  'http_proxy', 'https_proxy', 'no_proxy', 'all_proxy',
  'SSL_CERT_FILE', 'SSL_CERT_DIR', 'NODE_EXTRA_CA_CERTS', 'REQUESTS_CA_BUNDLE',
] as const;

/**
 * Minimal environment for agent sessions, exit checks and the fast test (decision B4:
 * no GitHub tokens, no SSH agent). Nothing from processEnv is inherited except the listed keys.
 */
export function buildAgentEnv(input: AgentEnvInput): Record<string, string> {
  const { processEnv, execDir, extraPath, claudeConfigDir, identity } = input;

  const seen = new Set<string>();
  const pathEntries: string[] = [];
  for (const entry of [execDir, ...extraPath, ...FALLBACK_PATH]) {
    if (!seen.has(entry)) {
      seen.add(entry);
      pathEntries.push(entry);
    }
  }

  const env: Record<string, string> = { PATH: pathEntries.join(':') };

  for (const key of COPIED_WHEN_DEFINED) {
    const value = processEnv[key];
    if (value !== undefined) env[key] = value;
  }

  Object.assign(env, {
    LANG: 'en_US.UTF-8',
    TERM: 'dumb',
    CI: '1',
    NO_COLOR: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '/usr/bin/false',
    GIT_SSH_COMMAND: '/usr/bin/false',
  });

  if (claudeConfigDir !== undefined) env.CLAUDE_CONFIG_DIR = claudeConfigDir;

  if (identity !== undefined) {
    env.GIT_AUTHOR_NAME = identity.name;
    env.GIT_COMMITTER_NAME = identity.name;
    env.GIT_AUTHOR_EMAIL = identity.email;
    env.GIT_COMMITTER_EMAIL = identity.email;
  }

  for (const key of PASSTHROUGH_WHEN_DEFINED) {
    const value = processEnv[key];
    if (value !== undefined) env[key] = value;
  }

  return env;
}
