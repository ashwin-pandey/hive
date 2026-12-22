import { describe, it, expect } from 'vitest';
import type { Exec, ExecResult } from '@orch/core/ports';
import { resolveCommand } from '../src/resolve-command';
import { resolveCommandCached } from '../src/resolve-command-cached';
import { createTestEnv } from '../src/testing/test-env';

const base: ExecResult = { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, truncated: false, durationMs: 1 };
const TIMEOUT: Partial<ExecResult> = { exitCode: null, signal: 'SIGTERM', timedOut: true };
const ALIAS = "claude-work='CLAUDE_CONFIG_DIR=$HOME/.claude-work claude'\n";

/** Scripted Exec: `command -v` finds only `claude`; each shell look-up takes the next scripted answer (the last one repeats). */
function scripted(shell: Array<Partial<ExecResult>>): Exec & { shellCalls: number } {
  const ex = {
    shellCalls: 0,
    async run(argv: readonly string[]): Promise<ExecResult> {
      if (argv[0] === '/bin/sh') return argv[4] === 'claude' ? { ...base, stdout: '/usr/bin/claude\n' } : { ...base, exitCode: 1 };
      const answer = shell[Math.min(ex.shellCalls, shell.length - 1)] ?? {};
      ex.shellCalls++;
      return { ...base, ...answer };
    },
  };
  return ex;
}
const env = { HOME: '/home/u', SHELL: '/bin/zsh', PATH: '/usr/bin' };
const fast = { backoffMs: 0 };

describe('resolveCommand', () => {
  it('uses a program on PATH as it is, without asking the shell', async () => {
    const ex = scripted([]);
    const r = await resolveCommand(ex, env, 'claude', fast);
    expect(r).toEqual({ ok: true, value: { bin: 'claude', args: [], env: {}, via: 'executable' } });
    expect(ex.shellCalls).toBe(0);
  });
  it('expands an alias the shell knows', async () => {
    const ex = scripted([{ stdout: ALIAS }]);
    const r = await resolveCommand(ex, env, 'claude-work', fast);
    expect(r).toMatchObject({ ok: true, value: { bin: 'claude', via: 'alias', env: { CLAUDE_CONFIG_DIR: '/home/u/.claude-work' } } });
    expect(ex.shellCalls).toBe(1);
  });
  it('tries again when the shell look-up times out, and succeeds on a later try', async () => {
    const ex = scripted([TIMEOUT, TIMEOUT, { stdout: ALIAS }]);
    const r = await resolveCommand(ex, env, 'claude-work', fast);
    expect(r.ok).toBe(true);
    expect(ex.shellCalls).toBe(3);
  });
  it('tries again when the shell exits without an answer', async () => {
    const ex = scripted([{ exitCode: 1 }, { stdout: ALIAS }]);
    expect((await resolveCommand(ex, env, 'claude-work', fast)).ok).toBe(true);
    expect(ex.shellCalls).toBe(2);
  });
  it('says the look-up timed out (not that the alias is missing) when every try timed out', async () => {
    const ex = scripted([TIMEOUT]);
    const r = await resolveCommand(ex, env, 'claude-work', { ...fast, shellTimeoutMs: 20000 });
    expect(ex.shellCalls).toBe(3);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain('timed out 3 times');
      expect(r.error).toContain('20 seconds each');
      expect(r.error).not.toContain('not an alias');
    }
  });
  it('keeps the plain message for a name that is neither a program nor an alias', async () => {
    const ex = scripted([{ exitCode: 1 }]);
    const r = await resolveCommand(ex, env, 'nope', fast);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('not an executable on PATH and not an alias');
  });
  it('passes the configured timeout to every look-up', async () => {
    const seen: Array<number | undefined> = [];
    const ex: Exec = { async run(argv, opts) { if (argv[0] !== '/bin/sh') seen.push(opts?.timeoutMs); return { ...base, exitCode: 1 }; } };
    await resolveCommand(ex, env, 'x', { ...fast, shellTimeoutMs: 1234, attempts: 2 });
    expect(seen).toEqual([1234, 1234]);
  });
});

describe('resolveCommandCached', () => {
  function ctxWith(ex: Exec) {
    const t = createTestEnv();
    return { t, ctx: { ...t.ctx, deps: { ...t.ctx.deps, exec: ex } } as typeof t.ctx };
  }
  it('asks the shell once while the answer is fresh', async () => {
    const ex = scripted([{ stdout: ALIAS }]);
    const { ctx } = ctxWith(ex);
    await resolveCommandCached(ctx, 'claude-work');
    await resolveCommandCached(ctx, 'claude-work');
    expect(ex.shellCalls).toBe(1);
  });
  it('keeps using the earlier answer when a later look-up fails, and logs it', async () => {
    const ex = scripted([{ stdout: ALIAS }, TIMEOUT]);
    const { t, ctx } = ctxWith(ex);
    const first = await resolveCommandCached(ctx, 'claude-work');
    t.clock.advance(11 * 60 * 1000);
    const second = await resolveCommandCached(ctx, 'claude-work');
    expect(first.ok).toBe(true);
    expect(second).toEqual(first);
    expect(t.log.find('command.lookup_failed_using_earlier').length).toBe(1);
  });
  it('does not remember a failure when there is no earlier answer', async () => {
    const ex = scripted([TIMEOUT, TIMEOUT, TIMEOUT, { stdout: ALIAS }]);
    const { ctx } = ctxWith(ex);
    expect((await resolveCommandCached(ctx, 'claude-work')).ok).toBe(false);
    expect((await resolveCommandCached(ctx, 'claude-work')).ok).toBe(true);
  });
});
