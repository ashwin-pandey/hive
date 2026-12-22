import type { CheckResult, ExitContract } from '@orch/core/types';
import { QA_TEST_GLOBS } from '@orch/core/ports';
import type { EngineCtx, SessionHandle } from '../engine-state';
import { readLatestResult } from '../read-latest-result';
import { formatList } from './format-list';

const QA_CHECK_KINDS: ReadonlySet<string> = new Set(['contract', 'fast_test']);
const FAILURE_OUTPUT_LINES = 20;

/** The last `max` lines of `text`; no lines for empty output, a final newline does not start a new line. */
function lastLines(text: string, max: number): string[] {
  if (text === '') return [];
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.slice(-max);
}

/** Check rows of this attempt (contract and fast_test only) in id order, with the output tail of every non-pass row. */
function formatCheckResults(rows: CheckResult[]): string {
  if (rows.length === 0) return '(none)';
  const lines: string[] = [];
  for (const row of rows) {
    const exit = row.exit_code ?? 'none';
    const seconds = (row.duration_ms / 1000).toFixed(1);
    lines.push(`- ${row.check_id}: ${row.status} (exit ${exit}, ${seconds} s)`);
    if (row.status !== 'pass') {
      for (const line of lastLines(row.output_tail, FAILURE_OUTPUT_LINES)) lines.push(`  ${line}`);
    }
  }
  return lines.join('\n');
}

/** The 16 prompt variables of a qa session (prompt-spec.md section 3). */
export async function buildQaVars(ctx: EngineCtx, h: SessionHandle, universal: string): Promise<Record<string, string>> {
  const task = h.task;
  if (task === null) throw new Error('qa session without task');
  const run = h.run;
  const { db, git, memory } = ctx.deps;

  const contract = JSON.parse(task.contract_json) as ExitContract;

  // After a retry the attempt counter restarts at 0, so rows of an earlier cycle share this attempt number: keep the newest row of each check.
  const newest = new Map<string, (typeof checkRowsAll)[number]>();
  const checkRowsAll = db.read
    .listChecks(task.id, task.attempt)
    .filter((row) => row.attempt === task.attempt && QA_CHECK_KINDS.has(row.kind))
    .sort((a, b) => a.id - b.id);
  for (const row of checkRowsAll) newest.set(row.kind + '/' + row.check_id, row);
  const checkRows = [...newest.values()];

  const changed = await git.diffNames(task.id);

  const result = await readLatestResult(ctx, run.id, task.n);
  const builderSummary = result === null
    ? '(none)'
    : `${result.summary}\nAssumptions:\n${formatList(result.assumptions)}`;

  const checksText = contract.checks.length === 0
    ? '(none)'
    : contract.checks
      .map((c) => `- ${c.id}: ${c.label}; argv: ${JSON.stringify(c.argv)}; expect: ${JSON.stringify(c.expect)}; timeout_s: ${c.timeout_s}`)
      .join('\n');

  return {
    universal_instructions: universal,
    run_id: run.id,
    task_id: task.id,
    task_n: String(task.n),
    task_title: task.title,
    task_description: task.description,
    scope_allow: formatList(contract.scope.allow),
    creates: formatList(contract.creates),
    allow_empty: contract.allow_empty ? 'true' : 'false',
    checks: checksText,
    check_results: formatCheckResults(checkRows),
    changed_files: formatList(changed),
    builder_summary: builderSummary,
    memory_notes: await memory.readSlice(run.id),
    attempt: String(task.attempt + 1),
    qa_test_globs: formatList([...QA_TEST_GLOBS]),
  };
}
