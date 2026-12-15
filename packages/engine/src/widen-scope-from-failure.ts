import type { ExitContract, Run, Task } from '@orch/core/types';
import { globToRegExp } from '@orch/policy/glob-to-reg-exp';
import { expandBraces } from '@orch/policy/expand-braces';
import type { EngineCtx } from './engine-state';
import { readRepoInfo } from './prompt-vars/read-repo-info';

const MAX_ADDED = 5;
const PATH_IN_OUTPUT = /[A-Za-z0-9_@.\/-]+\.(?:[cm]?[jt]sx?|py|go|rs|rb|java|kt|cs|php|swift)\b/g;
const TEST_LIKE = /(^|\/)(tests?|__tests__|spec|specs)\/|\.(test|spec)\.|_test\.|(^|\/)test_/i;

const matcher = (globs: string[]): ((p: string) => boolean) => {
  const res = globs.flatMap((g) => expandBraces(g)).map((g) => globToRegExp(g));
  return (p) => res.some((r) => r.test(p));
};

/**
 * Test files named in a failing post-merge output that this task may not edit yet. A task that changes behavior an older test asserts
 * can only finish when it may update that test; the plan does not always list it. Pure.
 *
 * A path qualifies when it is tracked in the repository, looks like a test, is not already in the task's scope, is not protected by
 * this task, and is not claimed by another unfinished task.
 */
export function testFilesToWiden(output: string, tracked: string[], contract: ExitContract, othersAllow: string[]): string[] {
  const trackedSet = new Set(tracked);
  const allowed = matcher(contract.scope.allow);
  const protectedBy = matcher(contract.protected);
  const claimed = matcher(othersAllow);
  const found = new Set<string>();
  for (const raw of output.match(PATH_IN_OUTPUT) ?? []) {
    const clean = raw.replace(/^\.\//, '');
    const hit = trackedSet.has(clean) ? clean : tracked.find((f) => clean.endsWith('/' + f));
    if (hit === undefined || !TEST_LIKE.test(hit) || allowed(hit) || protectedBy(hit) || claimed(hit)) continue;
    found.add(hit);
    if (found.size >= MAX_ADDED) break;
  }
  return [...found];
}

/**
 * After a red post-merge test run, or when a builder reports it is blocked by tests it may not edit: lets the task edit the test files that failed. Saves the wider scope on the task so the next builder
 * session, its policy and the scope check all use it. Returns the files added; never throws.
 */
export async function widenScopeFromFailure(ctx: EngineCtx, run: Run, task: Task, output: string): Promise<string[]> {
  try {
    const contract = JSON.parse(task.contract_json) as ExitContract;
    const { files } = await readRepoInfo(ctx, run, 'refs/heads/' + run.run_branch);
    const othersAllow = ctx.deps.db.read
      .listTasks(run.id)
      .filter((t) => t.id !== task.id && t.state !== 'merged' && t.state !== 'skipped' && t.state !== 'cancelled')
      .flatMap((t) => (JSON.parse(t.contract_json) as ExitContract).scope.allow);
    const added = testFilesToWiden(output, files, contract, othersAllow);
    if (added.length === 0) return [];
    const next: ExitContract = { ...contract, scope: { ...contract.scope, allow: [...contract.scope.allow, ...added] } };
    ctx.deps.db.tx((t) => {
      t.updateTask(task.id, task.state, { contract_json: JSON.stringify(next) });
    });
    ctx.deps.log.info('scope.widened', { run: run.id, task: task.id, files: added.join(',') });
    return added;
  } catch (e) {
    ctx.deps.log.warn('scope.widen_failed', { run: run.id, task: task.id, error: e instanceof Error ? e.message : String(e) });
    return [];
  }
}
