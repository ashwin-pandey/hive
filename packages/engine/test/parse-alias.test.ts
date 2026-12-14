import { describe, expect, it } from 'vitest';
import { aliasDefinitionFrom, parseAliasDefinition } from '../src/parse-alias';
import { resolveCommand } from '../src/resolve-command';

const HOME = '/Users/me';

describe('parseAliasDefinition', () => {
  it('expands the common shape: env assignments, program, arguments', () => {
    expect(parseAliasDefinition('CLAUDE_CONFIG_DIR=$HOME/.claude-work claude', HOME)).toEqual({
      ok: true, value: { bin: 'claude', args: [], env: { CLAUDE_CONFIG_DIR: '/Users/me/.claude-work' } },
    });
    expect(parseAliasDefinition('A=1 B="x y" ${HOME}/bin/codex --profile work', HOME)).toEqual({
      ok: true, value: { bin: '/Users/me/bin/codex', args: ['--profile', 'work'], env: { A: '1', B: 'x y' } },
    });
    expect(parseAliasDefinition("claude --append 'a b'", HOME)).toMatchObject({ ok: true, value: { bin: 'claude', args: ['--append', 'a b'] } });
    expect(parseAliasDefinition('~/bin/agy', HOME)).toMatchObject({ ok: true, value: { bin: '/Users/me/bin/agy' } });
  });
  it('keeps $HOME literal inside single quotes', () => {
    expect(parseAliasDefinition("X='$HOME' claude", HOME)).toMatchObject({ ok: true, value: { env: { X: '$HOME' } } });
  });
  it('refuses anything that needs a real shell', () => {
    for (const bad of ['a; b', 'a && b', 'a | b', 'a > f', 'echo $(date)', 'echo `x`', 'X=$FOO claude', 'claude *', '', 'X=1']) {
      expect(parseAliasDefinition(bad, HOME).ok, bad).toBe(false);
    }
  });
});

describe('aliasDefinitionFrom', () => {
  it('reads zsh and bash alias output and ignores shell noise', () => {
    expect(aliasDefinitionFrom("claude-work='CLAUDE_CONFIG_DIR=$HOME/.claude-work claude'\n", 'claude-work')).toBe('CLAUDE_CONFIG_DIR=$HOME/.claude-work claude');
    expect(aliasDefinitionFrom("loading plugins...\nalias cw='x y'\n", 'cw')).toBe('x y');
    expect(aliasDefinitionFrom('nothing here', 'cw')).toBeNull();
    expect(aliasDefinitionFrom("other='a'\n", 'cw')).toBeNull();
  });
});

type Reply = { stdout?: string; exitCode?: number };
function fakeExec(onCall: (argv: string[]) => Reply) {
  return { run: async (argv: string[]) => ({ stdout: '', stderr: '', exitCode: 0, timedOut: false, ...onCall(argv) }) } as never;
}
const ENV = { SHELL: '/bin/zsh', HOME, PATH: '/bin' };

describe('resolveCommand', () => {
  it('an executable on PATH is used as it is, without asking the shell', async () => {
    const calls: string[][] = [];
    const exec = fakeExec((a) => { calls.push(a); return { stdout: '/usr/bin/claude\n' }; });
    expect(await resolveCommand(exec, ENV, 'claude')).toEqual({ ok: true, value: { bin: 'claude', args: [], env: {}, via: 'executable' } });
    expect(calls).toHaveLength(1);
  });
  it('an alias is read from the user shell once and expanded', async () => {
    const calls: string[][] = [];
    const exec = fakeExec((a) => {
      calls.push(a);
      if (a[0] === '/bin/sh') return a[4] === 'claude' ? { stdout: '/u/claude\n' } : { exitCode: 1 };
      return { stdout: "claude-work='CLAUDE_CONFIG_DIR=$HOME/.claude-work claude'\n" };
    });
    const r = await resolveCommand(exec, ENV, 'claude-work');
    expect(r).toEqual({ ok: true, value: { bin: 'claude', args: [], env: { CLAUDE_CONFIG_DIR: '/Users/me/.claude-work' }, via: 'alias' } });
    expect(calls.find((c) => c[0] === '/bin/zsh')).toEqual(['/bin/zsh', '-ic', 'alias -- "$1"', 'hive', 'claude-work']);
  });
  it('explains a command that is neither an executable nor an alias, and an alias that needs a shell', async () => {
    const none = await resolveCommand(fakeExec((a) => (a[0] === '/bin/sh' ? { exitCode: 1 } : {})), ENV, 'nope');
    expect(none).toMatchObject({ ok: false });
    expect(!none.ok && none.error).toMatch(/not an executable on PATH and not an alias/);
    const bad = await resolveCommand(fakeExec((a) => (a[0] === '/bin/sh' ? { exitCode: 1 } : { stdout: "x='a && b'\n" })), ENV, 'x');
    expect(!bad.ok && bad.error).toMatch(/cannot be used/);
    const missing = await resolveCommand(fakeExec((a) => (a[0] === '/bin/sh' ? { exitCode: 1 } : { stdout: "x='ghost'\n" })), ENV, 'x');
    expect(!missing.ok && missing.error).toMatch(/ghost, which is not an executable/);
    expect(await resolveCommand(fakeExec(() => ({ exitCode: 1 })), ENV, '/no/such')).toMatchObject({ ok: false });
  });
});
