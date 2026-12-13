import type { RunId } from '@orch/core/types';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';

export type MergeJournal =
  | { v: 1; phase: 'merging'; task_branch: string; pre: string; started_at: number }
  | { v: 1; phase: 'done'; task_branch: string; pre: string; sha: string; finished_at: number };

function isJournal(x: unknown): x is MergeJournal {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  if (o.v !== 1) return false;
  if (typeof o.task_branch !== 'string' || typeof o.pre !== 'string') return false;
  if (o.phase === 'merging') return typeof o.started_at === 'number';
  if (o.phase === 'done') return typeof o.sha === 'string' && typeof o.finished_at === 'number';
  return false;
}

export async function readMergeJournal(ctx: GitContext, runId: RunId): Promise<MergeJournal | null> {
  const file = ctx.paths.journalFile(runId);
  if (!(await ctx.deps.fs.exists(file))) return null;
  const text = await ctx.deps.fs.readFile(file);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GitError('journal_inconsistent', `merge journal is not valid JSON: ${file}`, { paths: [file] });
  }
  if (!isJournal(parsed)) {
    throw new GitError('journal_inconsistent', `merge journal has an unexpected shape: ${file}`, { paths: [file] });
  }
  return parsed;
}
