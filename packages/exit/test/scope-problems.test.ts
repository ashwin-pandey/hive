import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { scopeProblems } from '../src/scope-problems';

const make = (allow: string[], deny: string[] = [], creates: string[] = []): ExitContract => ({
  scope: { allow, deny }, protected: [], creates, allow_empty: false, checks: [],
});

describe('scopeProblems (rules S3 and S4)', () => {
  it('S3: ** is refused because it reaches .orch/probe', () => {
    expect(scopeProblems(make(['**']))).toEqual(['S3 scope: allow glob "**" matches reserved path .orch/probe']);
  });
  it('S3: names the first probe path that matches', () => {
    expect(scopeProblems(make(['.git/**']))).toEqual(['S3 scope: allow glob ".git/**" matches reserved path .git/config']);
    expect(scopeProblems(make(['.claude/**']))).toEqual(['S3 scope: allow glob ".claude/**" matches reserved path .claude/settings.json']);
    expect(scopeProblems(make(['**/*.json']))).toEqual(['S3 scope: allow glob "**/*.json" matches reserved path .claude/settings.json']);
  });
  it('S3: one problem per offending glob, in glob order', () => {
    expect(scopeProblems(make(['src/**', '.orch/**', '.git/**'])).map((p) => p.slice(0, 30))).toEqual([
      'S3 scope: allow glob ".orch/**',
      'S3 scope: allow glob ".git/**"',
    ]);
  });
  it('accepts normal globs', () => {
    expect(scopeProblems(make(['src/**', 'test/**', '*.md']))).toEqual([]);
  });
  it('S4: a creates path outside allow is refused', () => {
    expect(scopeProblems(make(['src/**'], [], ['docs/a.md']))).toEqual(['S4 scope: creates path "docs/a.md" is not matched by scope.allow']);
  });
  it('S4: a creates path matched by deny is refused', () => {
    expect(scopeProblems(make(['src/**'], ['src/generated/**'], ['src/generated/a.ts']))).toEqual(['S4 scope: creates path "src/generated/a.ts" is matched by scope.deny']);
  });
  it('S4: one problem per path and a valid path passes', () => {
    expect(scopeProblems(make(['src/**'], [], ['src/ok.ts', 'x/a', 'y/b']))).toEqual([
      'S4 scope: creates path "x/a" is not matched by scope.allow',
      'S4 scope: creates path "y/b" is not matched by scope.allow',
    ]);
  });
  it('S3 problems come before S4 problems', () => {
    expect(scopeProblems(make(['**'], [], ['.orch/x']))).toEqual(['S3 scope: allow glob "**" matches reserved path .orch/probe']);
    expect(scopeProblems(make(['**'], ['.orch/**'], ['.orch/x']))).toEqual([
      'S3 scope: allow glob "**" matches reserved path .orch/probe',
      'S4 scope: creates path ".orch/x" is matched by scope.deny',
    ]);
  });
});
