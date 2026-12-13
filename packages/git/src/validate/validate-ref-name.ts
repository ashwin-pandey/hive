import { GitError } from '../git-error';

const MAX_LENGTH = 200;
const REF_CHARS = /^[A-Za-z0-9._\/-]+$/;

export function validateRefName(ref: string): void {
  if (typeof ref !== 'string') throw new GitError('invalid_input', 'ref name must be a string');
  if (ref.length < 1 || ref.length > MAX_LENGTH) {
    throw new GitError('invalid_input', `ref name must be 1 to ${MAX_LENGTH} characters`);
  }
  if (!REF_CHARS.test(ref)) throw new GitError('invalid_input', `ref name has invalid characters: ${ref}`);
  if (ref.startsWith('-')) throw new GitError('invalid_input', `ref name must not start with '-': ${ref}`);
  if (ref.includes('..')) throw new GitError('invalid_input', `ref name must not contain '..': ${ref}`);
}
