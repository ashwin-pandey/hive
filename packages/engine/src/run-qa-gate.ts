// Subpath imports: bare '@orch/core' has no exports entry (see engine-state.ts).
import { compileGlobs } from '@orch/core/compile-globs';
import { QA_TEST_GLOBS } from '@orch/core/ports';
import type { Task } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

const TIP_PREFIX = 'tip:';
const isQaTestPath = compileGlobs([...QA_TEST_GLOBS]);

/**
 * QA gate (engine-spec.md section 8.5): commits the QA work, then checks that QA only added new test files
 * since the builder tip recorded in the `scope` check row of the current attempt.
 * Git errors are not caught here; the caller handles them.
 */
export async function runQaGate(ctx: EngineCtx, task: Task): Promise<{ ok: boolean; path: string | null }> {
  const { db, git, exit } = ctx.deps;

  await git.finalCommit(task.id, 'qa: add tests for t' + task.n, true);

  const scope = db.read
    .listChecks(task.id, task.attempt)
    .find((row) => row.kind === 'scope' && row.check_id === 'scope');
  if (!scope || !scope.output_tail.startsWith(TIP_PREFIX)) return { ok: true, path: null };
  const tip = scope.output_tail.slice(TIP_PREFIX.length).split('\n')[0] ?? '';

  const entries = await git.diffStatusSince(task.id, tip);
  const res = exit.qaScopeCheck(entries);
  const offender = entries.find((e) => e.status !== 'A' || !isQaTestPath(e.path));

  return { ok: res.status === 'pass', path: offender?.path ?? null };
}
