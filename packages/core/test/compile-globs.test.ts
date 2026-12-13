import { describe, expect, it } from 'vitest';
import { compileGlobs } from '../src/compile-globs';

describe('compileGlobs', () => {
  it('matches src/** against nested paths, dot paths and the folder itself', () => {
    const m = compileGlobs(['src/**']);
    expect(m('src/a.ts')).toBe(true);
    expect(m('src/a/b/c.ts')).toBe(true);
    expect(m('src/.hidden/x')).toBe(true);
    expect(m('src')).toBe(true);
    expect(m('srcx/a.ts')).toBe(false);
  });

  it('keeps single star inside one path segment', () => {
    const m = compileGlobs(['src/*.ts']);
    expect(m('src/a.ts')).toBe(true);
    expect(m('src/a/b.ts')).toBe(false);
    const md = compileGlobs(['*.md']);
    expect(md('README.md')).toBe(true);
    expect(md('docs/a.md')).toBe(false);
  });

  it('matches **/*.test.* at any depth', () => {
    const m = compileGlobs(['**/*.test.*']);
    expect(m('c.test.ts')).toBe(true);
    expect(m('a/b/c.test.ts')).toBe(true);
    expect(m('a/b/c.ts')).toBe(false);
  });

  it('is case sensitive and treats a backslash as an ordinary character', () => {
    const m = compileGlobs(['src/**']);
    expect(m('SRC/a')).toBe(false);
    expect(m('src\\b.ts')).toBe(false);
  });

  it('returns true when any glob matches and false for an empty list', () => {
    const m = compileGlobs(['package.json', 'test/**']);
    expect(m('package.json')).toBe(true);
    expect(m('test/x.ts')).toBe(true);
    expect(m('src/x.ts')).toBe(false);
    expect(compileGlobs([])('anything')).toBe(false);
  });

  it('does not treat a leading ! as negation (nonegate)', () => {
    const m = compileGlobs(['!src/**']);
    expect(m('other/file.ts')).toBe(false);
  });

  it('expands braces', () => {
    const m = compileGlobs(['src/**/*.{ts,tsx}']);
    expect(m('src/a/b.tsx')).toBe(true);
    expect(m('src/a/b.js')).toBe(false);
  });
});
