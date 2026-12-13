import { GitError } from './git-error';

// Fixed backoff after failed attempts 1, 2 and 3. Four attempts in total.
const DELAYS_MS: readonly number[] = [2000, 8000, 30000];

export async function retryGit<T>(
  fn: () => Promise<T>,
  sleep: (ms: number) => Promise<void>,
  beforeRetry?: (err: GitError) => Promise<void>,
): Promise<T> {
  for (let failed = 0; ; failed++) {
    try {
      return await fn();
    } catch (err) {
      const retriable = err instanceof GitError && err.retryable;
      if (!retriable || failed >= DELAYS_MS.length) throw err;
      await beforeRetry?.(err);
      await sleep(DELAYS_MS[failed]);
    }
  }
}
