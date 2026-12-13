import { describe, expect, it } from 'vitest';
import type { Policy } from '@orch/core/ports';
import { buildPolicyFlags } from '../src/build-policy-flags';

const FIXED = ['--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--setting-sources', 'user', '--disable-slash-commands', '--strict-mcp-config'];

function policy(allow: string[], deny: string[]): Policy {
  return {
    allowedTools: allow,
    disallowedTools: deny,
    settingsPath: '/Users/dev/.orch/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json',
    settingsJson: { permissions: { allow, deny } },
  };
}

describe('buildPolicyFlags', () => {
  it('returns fixed flags, --settings path, then both tool lists as variadic values', () => {
    expect(buildPolicyFlags(policy(['Read(./**)', 'Bash(pnpm typecheck)'], ['Edit(.git)', 'Bash(gh*)']))).toEqual([
      ...FIXED,
      '--settings',
      '/Users/dev/.orch/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json',
      '--allowedTools',
      'Read(./**)',
      'Bash(pnpm typecheck)',
      '--disallowedTools',
      'Edit(.git)',
      'Bash(gh*)',
    ]);
  });

  it('keeps list entries as single elements even when they contain spaces', () => {
    const flags = buildPolicyFlags(policy(['Bash(git diff --stat)'], ['Bash(nc *)']));
    expect(flags).toContain('Bash(git diff --stat)');
    expect(flags).toContain('Bash(nc *)');
  });

  it('with empty lists the two tool flags follow each other', () => {
    const flags = buildPolicyFlags(policy([], []));
    expect(flags.slice(-2)).toEqual(['--allowedTools', '--disallowedTools']);
    expect(flags).toHaveLength(FIXED.length + 2 + 2);
  });

  it('returns a new array each call and does not change the policy', () => {
    const p = policy(['Read(./**)'], ['Edit(.git)']);
    const a = buildPolicyFlags(p);
    const b = buildPolicyFlags(p);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    a.push('--extra');
    expect(p.allowedTools).toEqual(['Read(./**)']);
    expect(buildPolicyFlags(p)).toEqual(b);
  });
});
