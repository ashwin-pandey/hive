import type { ReadyOutput } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { sleepGapStep } from './sleep-gap-step';
import { expireLimitWaits } from './expire-limit-waits';
import { autoResumeLimitPausedRuns } from './auto-resume-limit-paused-runs';
import { settleEndedStep } from './settle-ended-step';
import { planningStep } from './planning-step';
import { promoteStep } from './promote-step';
import { dispatchStep } from './dispatch-step';
import { jobsStep } from './jobs-step';
import { budgetStep } from './budget-step';
import { completionStep } from './completion-step';
import { freeSlots } from './free-slots';

/** One scheduling pass: the nine steps in order, each isolated. Never throws; does not schedule the next tick. */
export async function tick(ctx: EngineCtx): Promise<void> {
  if (ctx.state.shuttingDown || ctx.state.tickRunning) return;
  ctx.state.tickRunning = true;
  try {
    const now = ctx.deps.clock.now();

    const step = async (name: string, fn: () => unknown): Promise<void> => {
      try {
        await fn();
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        try {
          ctx.deps.log.error('tick.error', { step: name, error: message });
        } catch {
          // logging must not stop the tick
        }
        try {
          ctx.deps.db.tx((t) => {
            t.insertEvent({
              run_id: null,
              task_id: null,
              session_id: null,
              ts: now,
              kind: 'error',
              payload: { code: 'tick_step', message, scope: 'tick:' + name },
            });
          });
        } catch {
          // writing the error event must not stop the tick
        }
      }
    };

    let slots = 0;
    let r: ReadyOutput = { promote: [], dispatch: [] };

    await step('sleep_gap', () => sleepGapStep(ctx, now));
    await step('limit_waits', async () => {
      expireLimitWaits(ctx, now);
      await autoResumeLimitPausedRuns(ctx, now);
    });
    await step('settle', () => settleEndedStep(ctx));
    await step('planning', async () => {
      const s = freeSlots(ctx);
      slots = await planningStep(ctx, s);
    });
    await step('promote', async () => {
      r = await promoteStep(ctx, now);
    });
    await step('dispatch', async () => {
      slots = await dispatchStep(ctx, r, slots, now);
    });
    await step('jobs', () => jobsStep(ctx));
    await step('budget', () => budgetStep(ctx, now));
    await step('completion', () => completionStep(ctx));
  } finally {
    ctx.state.tickRunning = false;
  }
}
