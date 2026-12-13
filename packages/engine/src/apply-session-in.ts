import type { Tx, Machine } from '@orch/core/ports';
import type { SessionId } from '@orch/core/types';
import type { SessionState } from '@orch/core/enums';
import { selectTransition } from '@orch/core/select-transition';
import transitions from '@orch/core/transitions.json';
import type { ApplyOpts, ApplyResult, EffectCtx, SessionParams } from './effect-types';
import type { EffectRegistry } from './run-effects';
import type { ApplyInArgs } from './apply-task-in';
import { buildGuardFacts } from './build-guard-facts';
import { CasFailure } from './cas-failure';

// Plain property lookup so Proxy-built registries resolve (same contract as runEffects: name[:suffix]).
function runSessionEffects(names: string[], ec: EffectCtx, reg: EffectRegistry): void {
  for (const name of names) {
    const colon = name.indexOf(':');
    const base = colon === -1 ? name : name.slice(0, colon);
    ec.suffix = colon === -1 ? null : name.slice(colon + 1);
    const fn = reg[base];
    if (!fn) throw new Error('unknown effect ' + base);
    fn(ec);
  }
}

export function applySessionIn(a: ApplyInArgs, sessionId: SessionId, event: string, o: ApplyOpts<SessionState, SessionParams>): ApplyResult {
  const { t } = a;
  const found = t.getSession(sessionId);
  if (found === null) return { applied: false, reason: 'missing' };
  const session = { ...found };
  if (session.state !== o.expected_from) return { applied: false, reason: 'cas' };
  const foundTask = session.task_id ? t.getTask(session.task_id) : null;
  const task = foundTask === null ? null : { ...foundTask };
  const run = t.getRun(session.run_id);
  const params = (o.params ?? {}) as SessionParams;
  const facts = buildGuardFacts(t, { task, run, params } as Parameters<typeof buildGuardFacts>[1]);
  const machine = (transitions as unknown as { machines: { session: Machine } }).machines.session;
  const tr = selectTransition(machine, session.state, event, facts, a.ctx.deps.config.caps);
  if (tr === null) return { applied: false, reason: 'no_transition' };

  const now = a.ctx.deps.clock.now();
  const patch: Record<string, unknown> = { state: tr.to, updated_at: now };
  const ec = {
    t, ctx: a.ctx, machine: 'session', event, suffix: null, task, run, session,
    patch, params, now, post: [], apply: a.nested,
  } as unknown as EffectCtx;
  runSessionEffects(tr.effects, ec, a.reg);
  if (!t.updateSession(session.id, session.state, patch as Partial<typeof session>)) throw new CasFailure();

  t.insertEvent({
    run_id: session.run_id,
    task_id: session.task_id,
    session_id: session.id,
    ts: now,
    kind: 'session.state_changed',
    payload: {
      from: session.state,
      to: tr.to,
      outcome: (patch.outcome as string | null | undefined) ?? session.outcome ?? null,
      exit_reason: (patch.exit_reason as string | null | undefined) ?? session.exit_reason ?? null,
      role: session.role,
      profile_id: session.profile_id,
    },
  } as Parameters<Tx['insertEvent']>[0]);
  return { applied: true, from: session.state, to: tr.to, post: ec.post };
}
