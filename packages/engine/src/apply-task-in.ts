import type { Tx } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { TaskState } from '@orch/core/enums';
import type { Machine } from '@orch/core/ports';
import { selectTransition } from '@orch/core/select-transition';
import transitions from '@orch/core/transitions.json';
import type { EngineCtx } from './engine-state';
import type { ApplyOpts, ApplyResult, EffectCtx, NestedApply } from './effect-types';
import type { EffectRegistry } from './run-effects';
import { buildGuardFacts } from './build-guard-facts';
import { CasFailure } from './cas-failure';

export interface ApplyInArgs { t: Tx; ctx: EngineCtx; reg: EffectRegistry; nested: NestedApply }

// Same contract as runEffects (name[:suffix]), but looks effects up by plain property access so
// registries built as Proxies resolve; runEffects uses hasOwnProperty, which a Proxy registry fails.
function runTaskEffects(names: string[], ec: EffectCtx, reg: EffectRegistry): void {
  for (const name of names) {
    const colon = name.indexOf(':');
    const base = colon === -1 ? name : name.slice(0, colon);
    ec.suffix = colon === -1 ? null : name.slice(colon + 1);
    const fn = reg[base];
    if (!fn) throw new Error('unknown effect ' + base);
    fn(ec);
  }
}

const COUNTERS = ['attempt', 'infra_attempt', 'conflict_rounds', 'format_retries'] as const;

export function applyTaskIn(a: ApplyInArgs, taskId: TaskId, event: string, o: ApplyOpts<TaskState>): ApplyResult {
  const { t } = a;
  const found = t.getTask(taskId);
  if (found === null) return { applied: false, reason: 'missing' };
  // Snapshot: a Tx may hand out live row objects that later updates mutate in place.
  const task = { ...found };
  if (task.state !== o.expected_from) return { applied: false, reason: 'cas' };
  const run = t.getRun(task.run_id);
  const params = o.params ?? {};
  const facts = buildGuardFacts(t, { task, run, params });
  const machine = (transitions as unknown as { machines: { task: Machine } }).machines.task;
  const tr = selectTransition(machine, task.state, event, facts, a.ctx.deps.config.caps);
  if (tr === null) return { applied: false, reason: 'no_transition' };

  const now = a.ctx.deps.clock.now();
  const patch: Record<string, unknown> = { state: tr.to, updated_at: now };
  for (const name of tr.increments) {
    patch[name] = ((task as unknown as Record<string, number>)[name] ?? 0) + 1;
  }
  const ec: EffectCtx = {
    t, ctx: a.ctx, machine: 'task', event, suffix: null, task, run, session: null,
    patch, params, now, post: [], apply: a.nested,
  };
  runTaskEffects(tr.effects, ec, a.reg);
  // The table forbids a reason outside needs_you (CHECK on the task row). Leaving needs_you by any event, run_cancel and skip included, clears it.
  if (tr.to !== 'needs_you') patch.needs_reason = null;
  if (!t.updateTask(task.id, task.state, patch as Partial<typeof task>)) throw new CasFailure();

  const counter = (name: (typeof COUNTERS)[number]): number => (patch[name] as number | undefined) ?? task[name];
  const needsReason = tr.to === 'needs_you'
    ? ((patch.needs_reason as string | null | undefined) ?? task.needs_reason ?? null)
    : null;
  t.insertEvent({
    run_id: task.run_id,
    task_id: task.id,
    session_id: null,
    ts: now,
    kind: 'task.state_changed',
    payload: {
      from: task.state,
      to: tr.to,
      event,
      attempt: counter('attempt'),
      infra_attempt: counter('infra_attempt'),
      conflict_rounds: counter('conflict_rounds'),
      format_retries: counter('format_retries'),
      needs_reason: needsReason,
    },
  } as Parameters<Tx['insertEvent']>[0]);
  return { applied: true, from: task.state, to: tr.to, post: ec.post };
}
