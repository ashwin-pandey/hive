import { GitError } from '../git-error';

const MAX_LENGTH = 2000;

export function validateCommitMessage(message: string): void {
  if (typeof message !== 'string') throw new GitError('invalid_input', 'commit message must be a string');
  if (message.length < 1 || message.length > MAX_LENGTH) {
    throw new GitError('invalid_input', `commit message must be 1 to ${MAX_LENGTH} characters`);
  }
  if (message.includes('\u0000')) throw new GitError('invalid_input', 'commit message must not contain NUL');
}
