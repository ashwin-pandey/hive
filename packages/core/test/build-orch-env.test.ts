import { describe, expect, it } from 'vitest';
import { buildOrchEnv } from '../src/build-orch-env';

const FIXED = {
  LC_ALL: 'C', TERM: 'dumb', NO_COLOR: '1',
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/usr/bin/false',
  GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_SPINNER_DISABLED: '1',
};

describe('buildOrchEnv', () => {
  it('copies PATH, HOME, USER, LOGNAME, TMPDIR and adds the fixed keys', () => {
    const env = buildOrchEnv({ processEnv: { PATH: '/x:/y', HOME: '/Users/a', USER: 'a', LOGNAME: 'a', TMPDIR: '/tmp/t' } });
    expect(env).toEqual({ PATH: '/x:/y', HOME: '/Users/a', USER: 'a', LOGNAME: 'a', TMPDIR: '/tmp/t', ...FIXED });
  });

  it('passes the GitHub token and proxy settings through when defined', () => {
    const env = buildOrchEnv({
      processEnv: { PATH: '/x', GH_TOKEN: 'tok', GITHUB_TOKEN: 'tok2', GH_HOST: 'github.com', HTTPS_PROXY: 'http://p:1', no_proxy: 'localhost', SSL_CERT_FILE: '/c.pem', XDG_CONFIG_HOME: '/Users/a/.config' },
    });
    expect(env).toEqual({
      PATH: '/x', ...FIXED, GH_TOKEN: 'tok', GITHUB_TOKEN: 'tok2', GH_HOST: 'github.com', HTTPS_PROXY: 'http://p:1',
      no_proxy: 'localhost', SSL_CERT_FILE: '/c.pem', XDG_CONFIG_HOME: '/Users/a/.config',
    });
  });

  it('drops every variable that is not listed (edge: SSH_AUTH_SOCK, ANTHROPIC_API_KEY, AWS_*)', () => {
    const env = buildOrchEnv({ processEnv: { PATH: '/x', SSH_AUTH_SOCK: '/s', ANTHROPIC_API_KEY: 'k', AWS_SECRET_ACCESS_KEY: 'z', FOO: 'bar' } });
    expect(Object.keys(env).sort()).toEqual(['PATH', ...Object.keys(FIXED)].sort());
  });

  it('omits keys whose value is undefined and overrides LC_ALL and TERM', () => {
    const env = buildOrchEnv({ processEnv: { PATH: undefined, HOME: undefined, LC_ALL: 'en_US.UTF-8', TERM: 'xterm' } });
    expect(env).toEqual({ ...FIXED });
  });
});
