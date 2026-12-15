import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RunRequest } from '@orch/core/ports';
import { buildEnv } from '../../src/claude/build-env';

interface Golden { name: string; cfg: { path: string; home: string }; request: RunRequest; expected_env: Record<string, string> }
const golden = JSON.parse(readFileSync(new URL('../../fixtures/claude/argv.golden.json', import.meta.url), 'utf8')) as Golden[];
const g0 = golden[0]!;

describe('buildEnv', () => {
  for (const g of golden) {
    it(`golden: ${g.name}`, () => {
      expect(buildEnv(g.request, g.cfg)).toEqual(g.expected_env);
    });
  }
  it('adds the four git identity variables only when gitIdentity is set', () => {
    const env = buildEnv({ ...g0.request, env: {}, gitIdentity: { name: 'Orch Bot', email: 'bot@orch.invalid' } }, g0.cfg);
    expect(env.GIT_AUTHOR_NAME).toBe('Orch Bot');
    expect(env.GIT_COMMITTER_NAME).toBe('Orch Bot');
    expect(env.GIT_AUTHOR_EMAIL).toBe('bot@orch.invalid');
    expect(env.GIT_COMMITTER_EMAIL).toBe('bot@orch.invalid');
    expect(Object.keys(buildEnv({ ...g0.request, env: {}, gitIdentity: null }, g0.cfg)).some((k) => k.startsWith('GIT_AUTHOR'))).toBe(false);
  });
  it('contains nothing inherited from process.env and never a token', () => {
    const env = buildEnv({ ...g0.request, env: {} }, g0.cfg);
    expect(Object.keys(env).sort()).toEqual(['CLAUDE_CONFIG_DIR', 'GIT_ASKPASS', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_SYSTEM', 'GIT_TERMINAL_PROMPT', 'HOME', 'NO_COLOR', 'PATH']);
  });
  it('lets TZ, LANG, LC_ALL and ORCH_ keys override', () => {
    const env = buildEnv({ ...g0.request, env: { TZ: 'UTC', LANG: 'C', LC_ALL: 'C', ORCH_X: '1' } }, g0.cfg);
    expect([env.TZ, env.LANG, env.LC_ALL, env.ORCH_X]).toEqual(['UTC', 'C', 'C', '1']);
  });
  it('throws bad_env for GH_TOKEN, GITHUB_TOKEN, ANTHROPIC_API_KEY and lowercase keys', () => {
    for (const key of ['GH_TOKEN', 'GITHUB_TOKEN', 'ANTHROPIC_API_KEY', 'orch_x', 'PATH']) {
      expect(() => buildEnv({ ...g0.request, env: { [key]: 'x' } }, g0.cfg)).toThrow(`bad_env: ${key}`);
    }
  });
});

describe('buildEnv login user', () => {
  it('passes USER and LOGNAME when the config has a user, and omits them otherwise', () => {
    const req = { env: {}, accountConfigDir: '/acct', gitIdentity: null } as never;
    const base = { path: '/usr/bin', home: '/h' };
    expect(buildEnv(req, { ...base, user: 'dev' })).toMatchObject({ USER: 'dev', LOGNAME: 'dev' });
    expect(buildEnv(req, base)).not.toHaveProperty('USER');
  });
});
