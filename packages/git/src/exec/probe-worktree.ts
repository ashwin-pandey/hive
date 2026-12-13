import { realpath } from 'node:fs/promises';

import { gitCommonDirArgv } from '../argv/git-common-dir-argv';
import { symbolicRefArgv } from '../argv/symbolic-ref-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

async function resolveReal(p: string): Promise<string> {
  try {
    return await realpath(p);
  } catch {
    return p;
  }
}

export async function probeWorktree(
  ctx: GitContext,
  mirror: string,
  dir: string,
  checkBranch: boolean,
): Promise<{ valid: boolean; branch: string | null }> {
  try {
    const res = await runGit(ctx, gitCommonDirArgv(dir));
    const common = res.stdout.trim().replace(/\/+$/, '');
    if (common !== mirror && (await resolveReal(common)) !== (await resolveReal(mirror)))
      return { valid: false, branch: null };
  } catch (e) {
    if (e instanceof GitError && e.kind !== 'spawn_failed') return { valid: false, branch: null };
    throw e;
  }
  if (!checkBranch) return { valid: true, branch: null };
  try {
    const res = await runGit(ctx, symbolicRefArgv(dir));
    return { valid: true, branch: res.stdout.trim() };
  } catch (e) {
    if (e instanceof GitError) return { valid: true, branch: null };
    throw e;
  }
}
