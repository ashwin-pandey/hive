import type { Session } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { REAP_WAIT_MS } from './engine-constants';
import { applyLater } from './apply-later';
import { processEnded } from './process-ended';

function pidExists(ctx: EngineCtx, pid: number): boolean {
  try {
    ctx.state.proc.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signal(ctx: EngineCtx, pid: number, sig: 'SIGTERM' | 'SIGKILL'): void {
  try {
    ctx.state.proc.kill(pid, sig);
  } catch {
    // ignore: the group may already be gone
  }
}

/** True when the pid exists and its command line looks like one of our agent sessions (Claude or Antigravity stream-json, or `codex exec --json`). */
export async function isAliveAndOurs(ctx: EngineCtx, pid: number): Promise<boolean> {
  if (!pidExists(ctx, pid)) return false;
  const res = await ctx.deps.exec.run(['ps', '-o', 'command=', '-p', String(pid)]);
  if (res.exitCode !== 0) return false;
  const bin = ctx.deps.claudeBin.slice(ctx.deps.claudeBin.lastIndexOf('/') + 1);
  const out = res.stdout;
  const claudeOurs = out.includes('stream-json') && out.includes(bin);
  const agyOurs = out.includes('--output-format stream-json') && /(^|[\s/])agy(\s|$)/.test(out);
  const codexOurs = /(^|[\s/])codex(\s|$)/.test(out) && /\sexec\s/.test(out) && out.includes('--json');
  return claudeOurs || agyOurs || codexOurs;
}

/** Stops a leftover agent process (only if ours) and ends its session row. */
export async function reapSession(ctx: EngineCtx, s: Session): Promise<void> {
  const pid = s.pid;
  const ours = pid !== null && (await isAliveAndOurs(ctx, pid));
  if (ours) {
    signal(ctx, -pid, 'SIGTERM');
    let waited = 0;
    while (waited < REAP_WAIT_MS && pidExists(ctx, pid)) {
      await ctx.state.proc.sleep(250);
      waited += 250;
    }
    if (pidExists(ctx, pid)) signal(ctx, -pid, 'SIGKILL');
  }
  await applyLater(ctx).session(s.id, 'reaped', { expected_from: s.state });
  await processEnded(ctx, s.id);
}
