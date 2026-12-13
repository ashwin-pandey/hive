import type { RunId } from '@orch/core/types';
import { isAncestorArgv } from '../argv/is-ancestor-argv';
import { GitError } from '../git-error';
import { validateRefName } from '../validate/validate-ref-name';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

const RUN_REF = /^(?:refs\/heads\/)?orch\/(r-[0-9a-hjkmnp-tv-z]{6})\//;

export async function isAncestor(
  ctx: GitContext,
  ancestor: string,
  descendant: string,
  runId?: RunId,
): Promise<boolean> {
  validateRefName(ancestor);
  validateRefName(descendant);
  const found = RUN_REF.exec(ancestor)?.[1] ?? RUN_REF.exec(descendant)?.[1];
  const id = (found as RunId | undefined) ?? runId;
  if (!id) throw new GitError('invalid_input', 'cannot locate repository');
  const { mirror } = await ctx.runInfo(id);
  const r = await runGit(ctx, isAncestorArgv(mirror, ancestor, descendant), { okExit: [1] });
  return r.exitCode === 0;
}
