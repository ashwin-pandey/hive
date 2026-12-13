import type { EffectCtx } from '../effect-types';

export function killAllSessions(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) return;
  for (const s of ec.t.listSessions({ run_id: run.id, states: ['starting', 'running'] })) {
    const r = ec.apply.session(s.id, 'kill_run_cancel', { expected_from: s.state });
    if (r.applied) ec.post.push(...r.post);
  }
}
