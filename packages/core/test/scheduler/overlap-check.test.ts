import { describe, expect, it } from 'vitest';
import { overlapCheck, SHARED_FILES } from '../../src/scheduler/overlap-check';
import type { OverlapTask } from '../../src/types';

const task = (n: number, allow: string[], deps: number[] = [], owns_shared: string[] = []): OverlapTask => ({ n, deps, allow, owns_shared });

describe('overlapCheck', () => {
  it('exports the shared files in order', () => {
    expect(SHARED_FILES).toEqual(['package.json', 'pnpm-lock.yaml', 'package-lock.json', 'yarn.lock']);
  });

  it('reports one overlap between unrelated tasks', () => {
    const tasks = [task(1, ['src/api/**']), task(2, ['src/api/routes/**']), task(3, ['src/web/**'])];
    expect(overlapCheck({ tasks })).toEqual([{ kind: 'overlap', tasks: [1, 2], globs: ['src/api/**', 'src/api/routes/**'] }]);
  });

  it('skips pairs related through dependencies, transitively', () => {
    const tasks = [task(1, ['src/api/**']), task(2, ['src/api/routes/**'], [1]), task(3, ['src/api/x.ts'], [2])];
    expect(overlapCheck({ tasks })).toEqual([]);
  });

  it('reports overlap, then shared_unowned, then shared_multi_owner', () => {
    const tasks = [
      task(1, ['package.json', 'src/a/**'], [], ['package.json']),
      task(2, ['package.json']),
      task(3, ['lib/**'], [], ['package.json']),
    ];
    expect(overlapCheck({ tasks })).toEqual([
      { kind: 'overlap', tasks: [1, 2], globs: ['package.json', 'package.json'] },
      { kind: 'shared_unowned', tasks: [2], globs: ['package.json', 'package.json'] },
      { kind: 'shared_multi_owner', tasks: [1, 3], globs: ['package.json'] },
    ]);
  });

  it('flags a catch-all glob against every shared file in listed order', () => {
    const tasks = [task(1, ['src/**/*.ts']), task(2, ['src/**/*.md']), task(3, ['**'])];
    expect(overlapCheck({ tasks })).toEqual([
      { kind: 'overlap', tasks: [1, 3], globs: ['src/**/*.ts', '**'] },
      { kind: 'overlap', tasks: [2, 3], globs: ['src/**/*.md', '**'] },
      { kind: 'shared_unowned', tasks: [3], globs: ['**', 'package.json'] },
      { kind: 'shared_unowned', tasks: [3], globs: ['**', 'pnpm-lock.yaml'] },
      { kind: 'shared_unowned', tasks: [3], globs: ['**', 'package-lock.json'] },
      { kind: 'shared_unowned', tasks: [3], globs: ['**', 'yarn.lock'] },
    ]);
  });

  it('returns [] for empty input', () => {
    expect(overlapCheck({ tasks: [] })).toEqual([]);
  });

  it('does not flag a shared file that the task owns', () => {
    expect(overlapCheck({ tasks: [task(1, ['package.json'], [], ['package.json'])] })).toEqual([]);
  });

  it('uses the first overlapping glob pair, scanning a.allow outer and b.allow inner', () => {
    const tasks = [task(1, ['a/**', 'b/**']), task(2, ['b/x.ts', 'a/y.ts'])];
    expect(overlapCheck({ tasks })).toEqual([{ kind: 'overlap', tasks: [1, 2], globs: ['a/**', 'a/y.ts'] }]);
  });

  it('sorts multi-owner tasks ascending', () => {
    const tasks = [
      task(3, ['c/**'], [], ['yarn.lock']),
      task(1, ['a/**'], [], ['yarn.lock']),
    ];
    expect(overlapCheck({ tasks })).toEqual([{ kind: 'shared_multi_owner', tasks: [1, 3], globs: ['yarn.lock'] }]);
  });
});
