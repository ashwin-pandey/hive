import { runBranch } from '@orch/core/run-branch';
import type { RunId } from '@orch/core/types';
import { ghPrListArgv } from '../argv/gh-pr-list-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

interface PrItem {
  url: string;
  state: string;
}

function isPrItem(x: unknown): x is PrItem {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return typeof o.url === 'string' && typeof o.state === 'string';
}

export async function findPr(ctx: GitContext, runId: RunId): Promise<{ url: string } | null> {
  const { repo } = await ctx.runInfo(runId);
  const r = await runGit(ctx, ghPrListArgv(repo, runBranch(runId)), { timeoutMs: 120000 });
  let parsed: unknown;
  try {
    parsed = JSON.parse(r.stdout);
  } catch {
    throw new GitError('unknown', 'gh pr list returned invalid JSON');
  }
  if (!Array.isArray(parsed)) throw new GitError('unknown', 'gh pr list did not return an array');
  const items = parsed.filter(isPrItem);
  const pick = items.find((p) => p.state === 'OPEN') ?? items.find((p) => p.state === 'MERGED');
  return pick ? { url: pick.url } : null;
}
