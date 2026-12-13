import { GitError } from '../git-error';

const SHA_RE = /^[0-9a-f]{40}$/;
const TASK_REF_RE = /^orch\/r-[0-9a-hjkmnp-tv-z]{6}\/(run|t[1-9][0-9]*)$/;

export function validateTaskFromRef(ref: string): void {
  if (typeof ref !== 'string') {
    throw new GitError('invalid_input', 'fromRef must be a string');
  }
  if (SHA_RE.test(ref) || TASK_REF_RE.test(ref)) return;
  throw new GitError('invalid_input', `invalid task fromRef: ${JSON.stringify(ref)}`);
}
