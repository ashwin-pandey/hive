import { GitError } from '../git-error';

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function validateRepo(repo: string): void {
  const value: unknown = repo;
  if (typeof value !== 'string') {
    throw new GitError('invalid_input', `invalid repo: expected a string, got ${typeof value}`);
  }
  if (!REPO_PATTERN.test(value) || value.split('/').some((part) => part === '.' || part === '..')) {
    throw new GitError('invalid_input', `invalid repo: ${value}`);
  }
}
