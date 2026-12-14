import { describe, expect, it } from 'vitest';
import type { RunRequest } from '@orch/core/ports';
import { buildArgv, composePrompt } from '../../src/antigravity/build-argv';
import { buildEnv } from '../../src/antigravity/build-env';

const req = (over: Partial<RunRequest> = {}): RunRequest => ({
  sessionId: 's_00000001', runId: 'r-000001', taskId: null, role: 'builder', model: 'gemini-4-carbon-high', workdir: '/w', prompt: 'Do it.', system: 'Be careful.',
  limits: { maxTurns: 5, timeoutMs: 90500 }, policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null,
  accountConfigDir: '/acct', env: {}, rawLogPath: '/r', ...over,
}) as RunRequest;

describe('antigravity buildArgv', () => {
  it('runs headless with stream-json, the model, auto mode and a timeout rounded up to seconds', () => {
    const a = buildArgv(req());
    expect(a.slice(0, 2)).toEqual(['-p', 'Be careful.\n\n---\n\nDo it.']);
    expect(a).toEqual(expect.arrayContaining(['--model', 'gemini-4-carbon-high', '--output-format', 'stream-json', '--mode', 'auto', '--disable-slash-commands', '--print-timeout', '91s']));
  });
  it('sends only the prompt when there is no system text, and shields a leading dash', () => {
    expect(composePrompt({ system: '', prompt: 'Do it.' })).toBe('Do it.');
    expect(composePrompt({ system: '', prompt: '-rf' })).toBe('\n-rf');
  });
});

describe('antigravity buildEnv', () => {
  it('uses the account folder as HOME and inherits nothing else', () => {
    const e = buildEnv(req(), { path: '/usr/bin' });
    expect(e.HOME).toBe('/acct');
    expect(e.PATH).toBe('/usr/bin');
    expect(Object.keys(e).sort()).toEqual(['GIT_ASKPASS', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_SYSTEM', 'GIT_TERMINAL_PROMPT', 'HOME', 'NO_COLOR', 'PATH']);
  });
  it('adds the git identity and allowed overrides, and rejects other env keys', () => {
    const e = buildEnv(req({ gitIdentity: { name: 'n', email: 'e@x' }, env: { ORCH_X: '1' } }), { path: '/p' });
    expect(e).toMatchObject({ GIT_AUTHOR_NAME: 'n', GIT_COMMITTER_EMAIL: 'e@x', ORCH_X: '1' });
    expect(() => buildEnv(req({ env: { SECRET: '1' } }), { path: '/p' })).toThrow('bad_env: SECRET');
  });
});
