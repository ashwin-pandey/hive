import type { EffectCtx } from '../effect-types';

/** Run approval: stores the fast test command given in the event params. */
export function setFastTest(ec: EffectCtx): void {
  if (ec.params.fast_test === undefined) throw new Error('fast_test missing');
  ec.patch.fast_test = ec.params.fast_test;
}
