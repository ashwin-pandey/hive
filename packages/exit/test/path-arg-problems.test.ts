import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { pathArgProblems } from '../src/path-arg-problems';

const make = (argv: string[], creates: string[] = []): ExitContract => ({
  scope: { allow: ['src/**', 'test/**'], deny: [] }, protected: [], creates, allow_empty: false,
  checks: [{ id: 'unit', label: 'l', argv, expect: { exit: 0 }, timeout_s: 60 }],
});
const ctx = (base: string[] = [], earlier: string[] = []) => ({ baseFiles: new Set(base), earlierCreates: new Set(earlier) });
const missing = (p: string) => `S7 check unit: ${p} is not on the base branch and not created by an earlier task`;

describe('pathArgProblems (rule S7)', () => {
  it('35: a test file that exists nowhere is refused', () => {
    expect(pathArgProblems(make(['pnpm', 'exec', 'vitest', 'run', 'test/missing.test.ts']), ctx(['test/other.test.ts']))).toEqual([missing('test/missing.test.ts')]);
  });
  it('accepts a path on the base branch, in earlierCreates, or in this contract creates', () => {
    expect(pathArgProblems(make(['node', 'a/b.mjs']), ctx(['a/b.mjs']))).toEqual([]);
    expect(pathArgProblems(make(['node', 'a/b.mjs']), ctx([], ['a/b.mjs']))).toEqual([]);
    expect(pathArgProblems(make(['node', 'a/b.mjs'], ['a/b.mjs']), ctx())).toEqual([]);
  });
  it('drops a leading ./ before looking the path up and before printing it', () => {
    expect(pathArgProblems(make(['node', './src/a.ts']), ctx(['src/a.ts']))).toEqual([]);
    expect(pathArgProblems(make(['node', './src/a.ts']), ctx())).toEqual([missing('src/a.ts')]);
  });
  it('treats a bare file name with an extension as a path', () => {
    expect(pathArgProblems(make(['cat', 'README.md']), ctx())).toEqual([missing('README.md')]);
    expect(pathArgProblems(make(['cat', 'README.md']), ctx(['README.md']))).toEqual([]);
  });
  it('skips argv[0], options, assignments, urls, absolute paths and plain words', () => {
    expect(pathArgProblems(make(['scripts/run.sh', '--config=vitest.config.ts', '-c', 'FOO=bar.ts', 'https://x.io/a.js', '/abs/p.ts', 'test', 'run', 'v1.2', '--filter']), ctx())).toEqual([]);
  });
  it('reports each missing argument in order, for each check', () => {
    const c: ExitContract = {
      ...make(['node', 'a/x.js', 'b/y.js']),
      checks: [
        { id: 'one', label: 'l', argv: ['node', 'a/x.js', 'b/y.js'], expect: { exit: 0 }, timeout_s: 1 },
        { id: 'two', label: 'l', argv: ['node', 'c/z.js'], expect: { exit: 0 }, timeout_s: 1 },
      ],
    };
    expect(pathArgProblems(c, ctx(['b/y.js']))).toEqual([
      'S7 check one: a/x.js is not on the base branch and not created by an earlier task',
      'S7 check two: c/z.js is not on the base branch and not created by an earlier task',
    ]);
  });
  it('accepts a contract whose checks have no path arguments', () => {
    expect(pathArgProblems(make(['pnpm', 'typecheck']), ctx())).toEqual([]);
  });
});
