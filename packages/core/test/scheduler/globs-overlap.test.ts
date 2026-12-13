import { describe, expect, it } from 'vitest';
import { globsOverlap } from '../../src/scheduler/globs-overlap';

describe('globsOverlap', () => {
  const table: Array<[string, string, boolean]> = [
    ['src/**', 'src/a/b.ts', true],
    ['src/a/**', 'src/b/**', false],
    ['src/**/*.ts', 'src/**/*.md', false],
    ['src/**/*.ts', 'src/a/**', true],
    ['src/*.ts', 'lib/*.ts', false],
    ['a.ts', 'b.ts', false],
    ['a.ts', 'a.ts', true],
    ['docs/readme.md', 'src/**', false],
    ['.github/ci.yml', '**', true],
    ['**', 'src/**/*.ts', true],
    ['src/[ab]/x.ts', 'src/a/**', true],
  ];
  for (const [a, b, want] of table) {
    it(`${a} vs ${b} is ${want}`, () => {
      expect(globsOverlap(a, b)).toBe(want);
    });
    it(`is symmetric for ${a} and ${b}`, () => {
      expect(globsOverlap(b, a)).toBe(want);
    });
  }

  it('treats identical patterns as overlapping without matching', () => {
    expect(globsOverlap('x/**/*.zzz', 'x/**/*.zzz')).toBe(true);
  });

  it('is conservative for two patterns with the same prefix and different shapes', () => {
    expect(globsOverlap('src/**/a.ts', 'src/**/b.ts')).toBe(true);
  });
});
