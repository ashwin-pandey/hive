import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { readLatestResult } from '../src/read-latest-result';

const res = (summary: string) => JSON.stringify({ status: 'done', summary, files_changed: [], notes_for_memory: [], open_questions: [], assumptions: [] });

describe('readLatestResult', () => {
  it('returns the result of the highest attempt of the task number', async () => {
    const env = createTestEnv();
    const p = (n: number, a: number) => env.deps.paths.resultFile('r-000001', n, a);
    env.fs.files.set(p(2, 0), res('first'));
    env.fs.files.set(p(2, 1), res('second'));
    env.fs.files.set(p(2, 10), res('tenth'));
    env.fs.files.set(p(3, 5), res('other task'));
    expect((await readLatestResult(env.ctx, 'r-000001', 2))!.summary).toBe('tenth');
  });
  it('returns null when there is no file, the directory is missing, or the newest file is not valid JSON', async () => {
    const env = createTestEnv();
    expect(await readLatestResult(env.ctx, 'r-000001', 1)).toBeNull();
    env.fs.files.set(env.deps.paths.resultFile('r-000001', 1, 0), 'oops');
    expect(await readLatestResult(env.ctx, 'r-000001', 1)).toBeNull();
  });
  it('ignores names that only start with the same digits (t1 vs t10)', async () => {
    const env = createTestEnv();
    env.fs.files.set(env.deps.paths.resultFile('r-000001', 10, 3), res('ten'));
    expect(await readLatestResult(env.ctx, 'r-000001', 1)).toBeNull();
    expect((await readLatestResult(env.ctx, 'r-000001', 10))!.summary).toBe('ten');
  });
});
