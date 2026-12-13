import { describe, expect, it } from 'vitest';
import { validateRunRequest } from '../../src/claude/validate-run-request';

describe('validateRunRequest', () => {
  it('accepts a normal request', () => {
    expect(validateRunRequest({ env: { ORCH_FAKE_SCENARIO: 'success', TZ: 'UTC' }, prompt: 'Do it.', system: '' })).toBeNull();
  });
  it('rejects a forbidden env key with bad_env and names the first offending key', () => {
    expect(validateRunRequest({ env: { TZ: 'UTC', GH_TOKEN: 'x', GITHUB_TOKEN: 'y' }, prompt: 'p', system: '' })).toEqual({ code: 'bad_env', message: 'bad_env: GH_TOKEN' });
  });
  it('accepts exactly 200000 bytes of prompt plus system', () => {
    expect(validateRunRequest({ env: {}, prompt: 'a'.repeat(150000), system: 'b'.repeat(50000) })).toBeNull();
  });
  it('rejects 200001 bytes with prompt_too_large', () => {
    expect(validateRunRequest({ env: {}, prompt: 'a'.repeat(150000), system: 'b'.repeat(50001) })).toEqual({ code: 'prompt_too_large', message: 'prompt_too_large: 200001 bytes, maximum 200000' });
  });
  it('counts bytes, not characters (the euro sign is 3 bytes)', () => {
    expect(validateRunRequest({ env: {}, prompt: '€'.repeat(66667), system: '' })?.code).toBe('prompt_too_large');
    expect(validateRunRequest({ env: {}, prompt: '€'.repeat(66666), system: '' })).toBeNull();
  });
  it('checks env before size', () => {
    expect(validateRunRequest({ env: { PATH: '/x' }, prompt: 'a'.repeat(300000), system: '' })?.code).toBe('bad_env');
  });
});
