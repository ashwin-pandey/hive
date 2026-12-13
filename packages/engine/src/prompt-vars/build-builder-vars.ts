import type { EngineCtx, SessionHandle } from '../engine-state';
import type { ExitContract, RunId, Task } from '@orch/core/types';
import { mergeConflictInstruction } from '@orch/core/prompts/merge-conflict-instruction';
import { formatList, orNone } from './format-list';
import { readLatestResult } from '../read-latest-result';

const DEP_SUMMARY_MAX_CHARS = 300;

/** One `- <id>: <label>; argv: ...; expect: ...; timeout_s: <n>` line per contract check, or `(none)`. */
function formatChecks(contract: ExitContract): string {
  if (contract.checks.length === 0) return '(none)';
  return contract.checks
    .map((c) => `- ${c.id}: ${c.label}; argv: ${JSON.stringify(c.argv)}; expect: ${JSON.stringify(c.expect)}; timeout_s: ${c.timeout_s}`)
    .join('\n');
}

/** Direct dependencies of `task` in `n` order: merged ones with their last summary, skipped ones marked, others left out. */
async function formatDependencySummaries(ctx: EngineCtx, runId: RunId, task: Task): Promise<string> {
  const { db } = ctx.deps;
  const deps: Task[] = [];
  for (const d of db.read.listTaskDeps(task.run_id)) {
    if (d.task_id !== task.id) continue;
    const dep = db.read.getTask(d.depends_on);
    if (dep !== null) deps.push(dep);
  }
  deps.sort((a, b) => a.n - b.n);

  const lines: string[] = [];
  for (const dep of deps) {
    if (dep.state === 'merged') {
      const result = await readLatestResult(ctx, runId, dep.n);
      const summary = result === null ? '(no summary)' : result.summary.slice(0, DEP_SUMMARY_MAX_CHARS);
      lines.push(`- t${dep.n} ${dep.title}: ${summary}`);
    } else if (dep.state === 'skipped') {
      lines.push(`- t${dep.n} ${dep.title}: (skipped)`);
    }
  }
  return lines.length === 0 ? '(none)' : lines.join('\n');
}

/** The 21 variables of the builder prompt (prompt-spec.md section 3), built from the session handle. */
export async function buildBuilderVars(
  ctx: EngineCtx,
  h: SessionHandle,
  universal: string,
): Promise<Record<string, string>> {
  const task = h.task;
  if (task === null) throw new Error('builder session without task');

  const { run } = h;
  const { config } = ctx.deps;
  const contract = JSON.parse(task.contract_json) as ExitContract;

  return {
    universal_instructions: universal,
    run_id: run.id,
    goal: run.goal,
    user_guidance: orNone(task.guidance),
    task_id: task.id,
    task_n: String(task.n),
    task_title: task.title,
    phase: orNone(task.phase),
    task_description: task.description,
    scope_allow: formatList(contract.scope.allow),
    scope_deny: formatList(contract.scope.deny),
    protected_globs: formatList(contract.protected),
    creates: formatList(contract.creates),
    allow_empty: contract.allow_empty ? 'true' : 'false',
    checks: formatChecks(contract),
    dependency_summaries: await formatDependencySummaries(ctx, run.id, task),
    memory_notes: await ctx.deps.memory.readSlice(run.id),
    previous_failure: orNone(task.last_failure),
    attempt: String(task.attempt + 1),
    max_attempts: String(config.caps.quality_attempts),
    merge_instruction: h.was_merge_conflict ? mergeConflictInstruction(run.id) : '(none)',
  };
}
