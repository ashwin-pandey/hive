import type { EffectCtx } from '../effect-types';

const REASONS: Record<string, string> = {
  kill_cancel: 'cancel',
  kill_skip: 'skip',
  kill_run_cancel: 'run_cancel',
  timeout: 'timeout',
  reaped: 'reap',
};

export function killProcessGroup(ec: EffectCtx): void {
  if (!ec.session) return;
  const session = ec.session;
  const live = ec.ctx.state.live.get(session.id);
  if (!live) return;
  const reason = REASONS[ec.event];
  if (reason === undefined) return;
  ec.post.push(async () => {
    ec.ctx.deps.log.warn('session.kill', { session: session.id, reason });
    await live.adapter.cancel(live.run, reason as Parameters<typeof live.adapter.cancel>[1]);
  });
}
