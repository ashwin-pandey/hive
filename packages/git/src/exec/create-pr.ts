import { runBranch } from '@orch/core/run-branch';
import type { RunId } from '@orch/core/types';
import { ghPrCreateArgv } from '../argv/gh-pr-create-argv';
import { GitError } from '../git-error';
import { findPr } from './find-pr';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

const URL_RE = /^https:\/\/\S+\/pull\/\d+$/;

export async function createPr(
  ctx: GitContext,
  runId: RunId,
  title: string,
  body: string,
): Promise<{ url: string }> {
  const { repo, base_branch } = await ctx.runInfo(runId);
  const head = runBranch(runId);
  const t = title.slice(0, 256);
  const b = body.length <= 60000 ? body : `${body.slice(0, 59985)}\n...(truncated)`;

  const existing = await findPr(ctx, runId);
  if (existing) return existing;

  const create = (draft: boolean) =>
    runGit(ctx, ghPrCreateArgv({ repo, base: base_branch, head, title: t, body: b, draft }), {
      timeoutMs: 120000,
    });

  let result;
  try {
    try {
      result = await create(true);
    } catch (e) {
      if (e instanceof GitError && /Draft pull requests are not supported/i.test(e.stderrTail ?? '')) {
        result = await create(false);
      } else {
        throw e;
      }
    }
  } catch (e) {
    if (e instanceof GitError && /already exists/i.test(e.stderrTail ?? '')) {
      const p = await findPr(ctx, runId);
      if (p) return p;
    }
    throw e;
  }

  const lines = result.stdout
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '');
  let url: string | undefined;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i] as string;
    if (URL_RE.test(line)) {
      url = line;
      break;
    }
  }
  if (url === undefined) throw new GitError('unknown', 'gh pr create did not print a pull request url');
  ctx.fault('pr.afterCreate');
  return { url };
}
