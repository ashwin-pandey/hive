import type { Tx, Machine } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { RunState } from '@orch/core/enums';
import { selectTransition } from '@orch/core/select-transition';
import transitions from '@orch/core/transitions.json';
import type { ApplyOpts, ApplyResult, EffectCtx } from './effect-types';
import type { EffectRegistry } from './run-effects';
import type { ApplyInArgs } from './apply-task-in';
import { buildGuardFacts } from './build-guard-facts';
import { CasFailure } from './cas-failure';

// Plain property lookup so Proxy registries resolve (same contract as runEffects: name[:suffix]).
function runRunEffects(names: string[], ec: EffectCtx, reg: EffectRegistry): void {
  for (const name of names) {
    const colon = name.indexOf(':');
    const base = colon === -1 ? name : name.slice(0, colon);
    ec.suffix = colon === -1 ? null : name.slice(colon + 1);
    const fn = reg[base];
    if (!fn) throw new Error('unknown effect ' + base);
    fn(ec);
  }
}

export function applyRunIn(a: ApplyInArgs, runId: RunId, event: string, o: ApplyOpts<RunState>): ApplyResult {
  const { t } = a;
  const found = t.getRun(runId);
  if (found === null) return { applied: false, reason: 'missing' };
  const run = { ...found };
  if (run.state !== o.expected_from) return { applied: false, reason: 'cas' };
  const params = o.params ?? {};
  const facts = buildGuardFacts(t, { task: null, run, params });
  const machine = (transitions as unknown as { machines: { run: Machine } }).machines.run;
  const tr = selectTransition(machine, run.state, event, facts, a.ctx.deps.config.caps);
  if (tr === null) return { applied: false, reason: 'no_transition' };

  const now = a.ctx.deps.clock.now();
  const patch: Record<string, unknown> = { state: tr.to, updated_at: now };
  for (const name of tr.increments) {
    if (name === 'fix_rounds') patch.fix_rounds = run.fix_rounds + 1;
  }
  const ec: EffectCtx = {
    t, ctx: a.ctx, machine: 'run', event, suffix: null, task: null, run, session: null,
    patch, params, now, post: [], apply: a.nested,
  };
  runRunEffects(tr.effects, ec, a.reg);
  if (!t.updateRun(run.id, run.state, patch as Partial<typeof run>)) throw new CasFailure();

  const pauseReason = ('pause_reason' in patch ? patch.pause_reason : run.pause_reason) ?? null;
  t.insertEvent({
    run_id: run.id,
    task_id: null,
    session_id: null,
    ts: now,
    kind: 'run.state_changed',
    payload: { from: run.state, to: tr.to, event, pause_reason: pauseReason },
  } as Parameters<Tx['insertEvent']>[0]);
  return { applied: true, from: run.state, to: tr.to, post: ec.post };
}
