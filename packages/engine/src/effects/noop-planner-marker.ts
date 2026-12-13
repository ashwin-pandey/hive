import type { EffectCtx } from '../effect-types';

// Effect `insert_session_planner`: planner sessions are inserted by the tick,
// so this effect intentionally does nothing.
export function noopPlannerMarker(ec: EffectCtx): void {
  void ec;
}
