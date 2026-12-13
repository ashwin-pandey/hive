import type { EffectCtx } from '../effect-types';

/**
 * POST effect for `run_exit_check` and `run_final_check`. The checks job and the final-check job
 * are started by the tick (step 7), so this effect only schedules one kick after commit.
 */
export function kickEffect(ec: EffectCtx): void {
  ec.post.push(async () => {
    ec.ctx.kick();
  });
}
