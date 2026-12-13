import type { OrchEnvInput } from './ports';

// Variables copied from the caller's environment when they are defined.
const COPIED = ['PATH', 'HOME', 'USER', 'LOGNAME', 'TMPDIR'] as const;

// Variables passed through from the caller's environment when they are defined.
const PASSTHROUGH = [
  'GH_TOKEN', 'GITHUB_TOKEN', 'GH_HOST', 'GH_CONFIG_DIR', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'no_proxy', 'all_proxy',
  'SSL_CERT_FILE', 'SSL_CERT_DIR',
] as const;

// Always present; caller values for these keys are ignored.
const FIXED: Readonly<Record<string, string>> = {
  LC_ALL: 'C',
  TERM: 'dumb',
  NO_COLOR: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
  GIT_TERMINAL_PROMPT: '0',
  GIT_ASKPASS: '/usr/bin/false',
  GH_PROMPT_DISABLED: '1',
  GH_NO_UPDATE_NOTIFIER: '1',
  GH_SPINNER_DISABLED: '1',
};

/**
 * Environment for the orchestrator's own git and gh calls (git-spec.md section 2).
 * Pure: reads only `input.processEnv`. Every other variable is dropped.
 */
export function buildOrchEnv(input: OrchEnvInput): Record<string, string> {
  const { processEnv } = input;
  const env: Record<string, string> = {};

  for (const key of [...COPIED, ...PASSTHROUGH]) {
    const value = processEnv[key];
    if (value !== undefined) env[key] = value;
  }

  return { ...env, ...FIXED };
}
