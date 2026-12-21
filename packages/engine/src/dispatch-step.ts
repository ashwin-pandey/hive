import type { EpochMs, ProfileId } from '@orch/core/types';
import type { ReadyOutput } from '@orch/core/types';
import { budgetCheck } from '@orch/core/scheduler/budget-check';
import { pickProfile } from '@orch/core/scheduler/pick-profile';
import type { EngineCtx } from './engine-state';
import { setWait } from './set-wait';
import { beginSession } from './begin-session';
import { launchSession } from './launch-session';

/** Tick step 6: starts sessions for the dispatchable tasks and returns the remaining slots. */
export async function dispatchStep(ctx: EngineCtx, r: ReadyOutput, slots: number, now: EpochMs): Promise<number> {
  const { db, config } = ctx.deps;
  const { read } = db;
  const settings = read.getSettings();
  const sched = read.listSessionsForScheduling().map((s) => ({ ...s }));

  for (const item of r.dispatch) {
    if (slots <= 0) break;
    const { role } = item;
    const task = read.getTask(item.task_id);
    if (!task) continue;
    if (task.state !== (role === 'builder' ? 'ready' : 'qa')) continue;
    if (ctx.state.cancelling.has(task.run_id)) continue;
    if (role === 'qa' && Array.from(ctx.state.live.values()).some((l) => l.taskId === task.id)) continue;
    // A QA session that just ended is still being processed; do not start another.
    if (role === 'qa' && ctx.state.ending.has(task.id)) continue;
    const run = read.getRun(task.run_id);
    if (!run || run.state !== 'running') continue;

    const budget = budgetCheck({
      session_budget: run.session_budget,
      sessions: read.listSessions({ run_id: run.id }).filter((s) => s.role === 'builder' || s.role === 'qa'),
    });
    if (!budget.allowed) continue;

    let builderProfile: ProfileId | null = null;
    if (role === 'qa') {
      const builders = read.listSessions({ task_id: task.id, role: 'builder' });
      const last = builders[builders.length - 1];
      builderProfile = last ? last.profile_id : null;
    }
    const pick = pickProfile({
      role,
      builder_profile_id: builderProfile,
      profiles: read.listProfiles(),
      accounts: read.listAccounts(),
      sessions: sched,
      disallowed_models: settings.disallowed_models,
      park_threshold: settings.park_threshold,
      window_ms: config.scheduler.session_window_ms,
      now,
      prefer_capable: role === 'builder' && task.attempt >= 1,
    });
    if (!pick.ok) {
      setWait(ctx, task, pick.reason, pick.until);
      continue;
    }

    const h = beginSession(ctx, { task, run, role, profile_id: pick.profile_id });
    if (h === null) continue;
    sched.push({ profile_id: pick.profile_id, state: 'running', started_at: now, exit_reason: null });
    slots--;
    void launchSession(ctx, h);
  }
  return slots;
}
