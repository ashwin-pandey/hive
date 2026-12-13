import { GitError } from '../git-error';

const SHA_PATTERN = /^[0-9a-f]{40}$/;

export function validateSha(sha: string): void {
  const value: unknown = sha;
  if (typeof value !== 'string') {
    throw new GitError('invalid_input', `invalid sha: expected a string, got ${typeof value}`);
  }
  if (!SHA_PATTERN.test(value)) {
    throw new GitError('invalid_input', `invalid sha: ${value}`);
  }
}
