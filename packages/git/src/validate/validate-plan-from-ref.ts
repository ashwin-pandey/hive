import { GitError } from '../git-error';

const SHA_RE = /^[0-9a-f]{40}$/;
const ORIGIN_PREFIX = 'refs/remotes/origin/';
const BASE_RE = /^[A-Za-z0-9._\/-]+$/;

export function validatePlanFromRef(ref: string): void {
  if (typeof ref !== 'string') {
    throw new GitError('invalid_input', 'planFromRef must be a string');
  }
  if (SHA_RE.test(ref)) return;
  if (ref.startsWith(ORIGIN_PREFIX)) {
    const base = ref.slice(ORIGIN_PREFIX.length);
    if (
      base.length > 0 &&
      BASE_RE.test(base) &&
      !base.startsWith('-') &&
      !base.startsWith('/') &&
      !base.includes('..')
    ) {
      return;
    }
  }
  throw new GitError('invalid_input', `invalid plan fromRef: ${JSON.stringify(ref)}`);
}
