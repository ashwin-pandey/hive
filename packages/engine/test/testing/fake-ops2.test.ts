import { describe, it, expect } from 'vitest';
import { createFakeUsage } from '../../src/testing/fake-usage';
import { createFakePrompts } from '../../src/testing/fake-prompts';
import { createFakeExec } from '../../src/testing/fake-exec';

describe('createFakeUsage', () => {
  it('returns null parses by default and honours overrides', () => {
    const u = createFakeUsage();
    expect(u.parseLimitMessage('limit')).toBeNull();
    expect(u.parseRateLimitEvent({})).toBeNull();
    expect(u.computeLimitUntil({ kind: 'unknown' } as never, 5)).toBeNull();
    u.overrides.parseLimitMessage = () => ({ kind: 'session' }) as never;
    u.overrides.computeLimitUntil = () => 1800003600000;
    expect(u.computeLimitUntil(u.parseLimitMessage('x')!, 1)).toBe(1800003600000);
    expect(u.sessionsInWindow([{ account_id: 'a_000001', started_at: 10, exit_reason: null }, { account_id: 'a_000002', started_at: 10, exit_reason: null }], 'a_000001', 20, 100)).toBe(1);
  });
});

describe('createFakePrompts', () => {
  it('renders a predictable text and records kind and vars', () => {
    const p = createFakePrompts();
    const out = p.renderPrompt('builder', { goal: 'g' });
    expect(out).toEqual({ system: 'SYSTEM builder', user: 'USER builder {"goal":"g"}' });
    expect(p.calls).toEqual([{ kind: 'builder', vars: { goal: 'g' } }]);
  });
});

describe('createFakeExec', () => {
  it('returns a clean success by default and records the call', async () => {
    const x = createFakeExec();
    const r = await x.run(['git', 'status'], { cwd: '/w' });
    expect(r).toEqual({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, truncated: false, durationMs: 1 });
    expect(x.calls).toEqual([{ argv: ['git', 'status'], opts: { cwd: '/w' } }]);
  });
  it('the first matching handler wins and fills in the result', async () => {
    const x = createFakeExec();
    x.on((argv) => argv[0] === 'ps', { stdout: 'claude -p --output-format stream-json\n' });
    x.on(() => true, { exitCode: 1 });
    expect((await x.run(['ps', '-o', 'command=', '-p', '1'])).stdout).toContain('stream-json');
    expect((await x.run(['git', 'x'])).exitCode).toBe(1);
  });
});
