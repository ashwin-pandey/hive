import type { Clock, Fs } from '@orch/core/ports';
import { GitError } from './git-error';

const LOCK_MESSAGE = /Unable to create '([^']*\.lock)': File exists/;
const STALE_AFTER_MS = 60000;

// Deletes the lock file named in a `lock_busy` error when it is older than 60 s.
// Returns true only when a file was removed.
export async function removeStaleLock(fs: Fs, clock: Clock, err: GitError): Promise<boolean> {
  const match = LOCK_MESSAGE.exec(err.stderrTail);
  if (!match) return false;
  const path = match[1];
  let mtimeMs: number;
  try {
    mtimeMs = (await fs.stat(path)).mtimeMs;
  } catch {
    return false;
  }
  if (clock.now() - mtimeMs > STALE_AFTER_MS) {
    await fs.rm(path, { force: true });
    return true;
  }
  return false;
}
