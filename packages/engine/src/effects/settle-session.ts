import type { EffectCtx } from '../effect-types';

export function settleSession(ec: EffectCtx): void {
  const id = ec.params.session_id;
  if (id === undefined) return;
  const r = ec.apply.session(id, 'settle', { expected_from: 'ended' });
  if (r.applied) ec.post.push(...r.post);
}
