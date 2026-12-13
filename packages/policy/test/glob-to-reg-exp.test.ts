import { describe, expect, it } from 'vitest';
import { globToRegExp } from '../src/glob-to-reg-exp';

describe('globToRegExp', () => {
  it('returns a RegExp anchored at both ends', () => {
    const re = globToRegExp('src/a.ts');
    expect(re).toBeInstanceOf(RegExp);
    expect(re.test('src/a.ts')).toBe(true);
    expect(re.test('xsrc/a.ts')).toBe(false);
    expect(re.test('src/a.tsx')).toBe(false);
  });

  it('src/** matches anything under src/ at any depth but not src itself', () => {
    const re = globToRegExp('src/**');
    expect(re.test('src/a.ts')).toBe(true);
    expect(re.test('src/a/b/c.ts')).toBe(true);
    expect(re.test('src/')).toBe(true);
    expect(re.test('src')).toBe(false);
    expect(re.test('srcx/a.ts')).toBe(false);
  });

  it('** alone matches every path, including the reserved probe paths', () => {
    const re = globToRegExp('**');
    for (const p of ['a', 'a/b/c', '.orch/probe', '.git/config', '.claude/settings.json']) expect(re.test(p)).toBe(true);
  });

  it('a single * stays inside one path segment', () => {
    const re = globToRegExp('src/*.ts');
    expect(re.test('src/a.ts')).toBe(true);
    expect(re.test('src/a/b.ts')).toBe(false);
    expect(globToRegExp('*.md').test('docs/a.md')).toBe(false);
    expect(globToRegExp('*.md').test('.hidden.md')).toBe(true);
  });

  it('**/ matches zero or more leading directories', () => {
    const re = globToRegExp('src/**/x.ts');
    expect(re.test('src/x.ts')).toBe(true);
    expect(re.test('src/a/b/x.ts')).toBe(true);
    expect(re.test('src/a/y.ts')).toBe(false);
    const t = globToRegExp('**/*.test.*');
    expect(t.test('a.test.ts')).toBe(true);
    expect(t.test('x/y/a.test.ts')).toBe(true);
    expect(t.test('a.ts')).toBe(false);
  });

  it('.claude/** matches a file inside .claude', () => {
    expect(globToRegExp('.claude/**').test('.claude/settings.json')).toBe(true);
    expect(globToRegExp('.claude/**').test('claude/settings.json')).toBe(false);
  });

  it('? matches exactly one character that is not a slash', () => {
    const re = globToRegExp('a?c');
    expect(re.test('abc')).toBe(true);
    expect(re.test('ac')).toBe(false);
    expect(re.test('a/c')).toBe(false);
  });

  it('escapes regular-expression characters so they match literally', () => {
    expect(globToRegExp('a+b.c').test('a+b.c')).toBe(true);
    expect(globToRegExp('a+b.c').test('aab.c')).toBe(false);
    expect(globToRegExp('a+b.c').test('a+bxc')).toBe(false);
    expect(globToRegExp('a(b)[c]{d}|e^$').test('a(b)[c]{d}|e^$')).toBe(true);
  });
});
