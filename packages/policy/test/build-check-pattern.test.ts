import { describe, expect, it } from 'vitest';
import { buildCheckPattern } from '../src/build-check-pattern';
import { STRICT_PRESET } from '../src/strict-preset';

const DENY = STRICT_PRESET.static_deny_bash;

describe('buildCheckPattern', () => {
  it('joins a safe argv with single spaces inside Bash(...)', () => {
    expect(buildCheckPattern(['pnpm', 'typecheck'], DENY)).toBe('Bash(pnpm typecheck)');
    expect(buildCheckPattern(['pnpm', 'exec', 'vitest', 'run', 'test/api/health.test.ts'], DENY)).toBe(
      'Bash(pnpm exec vitest run test/api/health.test.ts)',
    );
    expect(buildCheckPattern(['node', 'scripts/ok.mjs', '--n=5'], DENY)).toBe('Bash(node scripts/ok.mjs --n=5)');
  });

  it('returns null when an element has a shell metacharacter, space, colon, glob character or is empty', () => {
    expect(buildCheckPattern(['node', 'scripts/check.mjs', 'a;rm -rf /'], DENY)).toBeNull();
    expect(buildCheckPattern(['pnpm', 'test', '$(whoami)'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', 'scripts/x.mjs', '`id`'], DENY)).toBeNull();
    expect(buildCheckPattern(['pnpm', 'run', 'test:unit'], DENY)).toBeNull();
    expect(buildCheckPattern(['pnpm', 'exec', 'vitest', 'run', 'test/*.test.ts'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', '', 'x'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', 'a b'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', 'a|b'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', 'a&b'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', 'a>b'], DENY)).toBeNull();
    expect(buildCheckPattern(['node', 'a?b'], DENY)).toBeNull();
  });

  it('returns null for an empty argv', () => {
    expect(buildCheckPattern([], DENY)).toBeNull();
  });

  it('returns null when the base name of argv[0] is in never_allow_argv0', () => {
    expect(buildCheckPattern(['sudo', 'pnpm', 'test'], DENY)).toBeNull();
    expect(buildCheckPattern(['/usr/bin/sudo', 'x'], DENY)).toBeNull();
    expect(buildCheckPattern(['bash', '-c', 'pnpm'], DENY)).toBeNull();
    expect(buildCheckPattern(['sh', 'run.sh'], DENY)).toBeNull();
    expect(buildCheckPattern(['env', 'FOO=1', 'pnpm', 'test'], [])).toBeNull();
    expect(buildCheckPattern(['gh', 'pr', 'list'], [])).toBeNull();
  });

  it('returns null when a Bash deny entry shadows the command', () => {
    expect(buildCheckPattern(['curl', '-sf', 'localhost'], DENY)).toBeNull();
    expect(buildCheckPattern(['git', 'push', 'origin', 'HEAD'], DENY)).toBeNull();
    expect(buildCheckPattern(['git', 'status'], ['Bash(git status)'])).toBeNull();
    expect(buildCheckPattern(['rm'], DENY)).toBeNull();
  });

  it('ignores deny entries that are not Bash rules', () => {
    expect(buildCheckPattern(['pnpm', 'test'], ['Edit(pnpm test)', 'Read(.env)'])).toBe('Bash(pnpm test)');
  });

  it('allows a pattern of exactly 300 characters and rejects 301', () => {
    const ok = ['node', 'a'.repeat(289)];
    expect(buildCheckPattern(ok, [])?.length).toBe(300);
    expect(buildCheckPattern(['node', 'a'.repeat(290)], [])).toBeNull();
  });

  it('does not change its inputs', () => {
    const argv = ['pnpm', 'test'];
    const deny = ['Bash(curl*)'];
    buildCheckPattern(argv, deny);
    expect(argv).toEqual(['pnpm', 'test']);
    expect(deny).toEqual(['Bash(curl*)']);
  });
});
