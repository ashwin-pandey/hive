import { describe, expect, it } from 'vitest';
import { buildAgentEnv } from '../src/build-agent-env';

const BASE_PROCESS = { PATH: '/x', HOME: '/Users/a', USER: 'a', TMPDIR: '/tmp/t', GH_TOKEN: 'tok', SSH_AUTH_SOCK: '/s' };

describe('buildAgentEnv', () => {
  it('matches the golden example from the git spec', () => {
    const env = buildAgentEnv({ processEnv: BASE_PROCESS, execDir: '/usr/local/n/bin', extraPath: ['/Users/a/Library/pnpm'] });
    expect(env).toEqual({
      PATH: '/usr/local/n/bin:/Users/a/Library/pnpm:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
      HOME: '/Users/a', USER: 'a', TMPDIR: '/tmp/t',
      LANG: 'en_US.UTF-8', TERM: 'dumb', CI: '1', NO_COLOR: '1',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_TERMINAL_PROMPT: '0',
      GIT_ASKPASS: '/usr/bin/false', GIT_SSH_COMMAND: '/usr/bin/false',
    });
  });

  it('never contains GH_TOKEN, GITHUB_TOKEN or SSH_AUTH_SOCK', () => {
    const env = buildAgentEnv({ processEnv: { ...BASE_PROCESS, GITHUB_TOKEN: 'x', ANTHROPIC_API_KEY: 'k', AWS_REGION: 'r' }, execDir: '/e', extraPath: [] });
    expect('GH_TOKEN' in env).toBe(false);
    expect('GITHUB_TOKEN' in env).toBe(false);
    expect('SSH_AUTH_SOCK' in env).toBe(false);
    expect('ANTHROPIC_API_KEY' in env).toBe(false);
    expect('AWS_REGION' in env).toBe(false);
  });

  it('keeps the first occurrence when PATH entries repeat', () => {
    const env = buildAgentEnv({ processEnv: BASE_PROCESS, execDir: '/usr/bin', extraPath: ['/opt/homebrew/bin', '/usr/bin', '/custom'] });
    expect(env.PATH).toBe('/usr/bin:/opt/homebrew/bin:/custom:/usr/local/bin:/bin:/usr/sbin:/sbin');
  });

  it('adds CLAUDE_CONFIG_DIR only when a config dir is given', () => {
    const without = buildAgentEnv({ processEnv: BASE_PROCESS, execDir: '/e', extraPath: [] });
    expect('CLAUDE_CONFIG_DIR' in without).toBe(false);
    const withDir = buildAgentEnv({ processEnv: BASE_PROCESS, execDir: '/e', extraPath: [], claudeConfigDir: '/h/accounts/a_4kx9m2/claude' });
    expect(withDir.CLAUDE_CONFIG_DIR).toBe('/h/accounts/a_4kx9m2/claude');
  });

  it('adds the four git identity variables only when an identity is given', () => {
    const env = buildAgentEnv({ processEnv: BASE_PROCESS, execDir: '/e', extraPath: [], identity: { name: 'orch', email: 'o@localhost' } });
    expect(env.GIT_AUTHOR_NAME).toBe('orch');
    expect(env.GIT_COMMITTER_NAME).toBe('orch');
    expect(env.GIT_AUTHOR_EMAIL).toBe('o@localhost');
    expect(env.GIT_COMMITTER_EMAIL).toBe('o@localhost');
    const none = buildAgentEnv({ processEnv: BASE_PROCESS, execDir: '/e', extraPath: [] });
    expect('GIT_AUTHOR_NAME' in none).toBe(false);
  });

  it('passes proxy and certificate variables through when defined', () => {
    const env = buildAgentEnv({
      processEnv: { ...BASE_PROCESS, HTTPS_PROXY: 'http://p:1', https_proxy: 'http://p:2', NODE_EXTRA_CA_CERTS: '/ca.pem', REQUESTS_CA_BUNDLE: '/b.pem', SSL_CERT_DIR: '/certs' },
      execDir: '/e', extraPath: [],
    });
    expect(env.HTTPS_PROXY).toBe('http://p:1');
    expect(env.https_proxy).toBe('http://p:2');
    expect(env.NODE_EXTRA_CA_CERTS).toBe('/ca.pem');
    expect(env.REQUESTS_CA_BUNDLE).toBe('/b.pem');
    expect(env.SSL_CERT_DIR).toBe('/certs');
  });

  it('omits HOME, USER, LOGNAME and TMPDIR when they are undefined', () => {
    const env = buildAgentEnv({ processEnv: {}, execDir: '/e', extraPath: [] });
    expect('HOME' in env).toBe(false);
    expect('USER' in env).toBe(false);
    expect('TMPDIR' in env).toBe(false);
    expect(env.CI).toBe('1');
  });
});
