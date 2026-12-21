import type { Task, TaskId } from '@orch/core/types';
import type { EffectCtx } from '../effect-types';
import { buildFixContract } from '../build-fix-contract';

const FIX_OUTPUT_CHARS = 2000;

/**
 * Run-machine effect `create_fix_task` (TX). Adds a ready fix task (no dependency rows) after a failed
 * final check and raises the session budget by one task's share.
 * `run.fix_rounds` is read before the transition increments it.
 */
export function createFixTask(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) throw new Error('run missing');
  if (run.fast_test === null) throw new Error('fast_test missing');

  const settings = ec.t.getSettings();
  const existing = ec.t.listTasks(run.id);
  const n = existing.reduce((max, task) => Math.max(max, task.n), 0) + 1;
  const output = (ec.params.fix_failure_text ?? '').slice(-FIX_OUTPUT_CHARS);

  const task: Task = {
    id: `${run.id}.t${n}` as TaskId,
    run_id: run.id,
    n,
    title: `Fix failing ${ec.params.smoke_test ? 'smoke test' : 'final check'} (round ${run.fix_rounds + 1})`,
    phase: 'fix',
    description: (ec.params.smoke_test
      ? 'The smoke test (the repository\'s `.hive/smoke.json`) failed on the integrated run branch. Fix the application so it passes; do not weaken or bypass the smoke test.'
      : 'The full test suite failed on the integrated run branch. Make it pass without weakening tests.') + '\n\n' + output,
    contract_json: JSON.stringify(buildFixContract(run.fast_test, ec.params.smoke_test)),
    state: 'ready',
    wait_reason: null,
    wait_until: null,
    needs_reason: null,
    attempt: 0,
    infra_attempt: 0,
    conflict_rounds: 0,
    format_retries: 0,
    last_failure: null,
    guidance: null,
    branch: null,
    base_sha: null,
    merged_sha: null,
    created_at: ec.now,
    updated_at: ec.now,
  };
  ec.t.insertTasks([task]);
  ec.patch.session_budget = (run.session_budget ?? 0) + settings.run_budget_per_task;
}
