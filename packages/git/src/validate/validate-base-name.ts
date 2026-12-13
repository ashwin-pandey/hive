import { GitError } from '../git-error';

const BASE_NAME_PATTERN = /^[A-Za-z0-9._/-]+$/;

export function validateBaseName(base: string): void {
  const value: unknown = base;
  if (typeof value !== 'string') {
    throw new GitError('invalid_input', `invalid base branch name: expected a string, got ${typeof value}`);
  }
  if (!BASE_NAME_PATTERN.test(value) || value.startsWith('-') || value.startsWith('/')) {
    throw new GitError('invalid_input', `invalid base branch name: ${value}`);
  }
}
