import type { EngineCtx } from './engine-state';
import { resolveCommand } from './resolve-command';
import type { ResolveResult } from './resolve-command';

/** A look-up that worked is trusted this long before it is asked again. */
const TTL_MS = 600000;
const caches = new WeakMap<object, Map<string, { at: number; result: ResolveResult & { ok: true } }>>();

/**
 * resolveCommand with a ten-minute memory per engine, so a run that starts many sessions asks the shell rarely.
 * When a fresh look-up fails (a busy shell) but an earlier one worked, the earlier answer is used: the alias did not change.
 * A failure with nothing earlier to fall back on is not kept.
 */
export async function resolveCommandCached(ctx: EngineCtx, name: string): Promise<ResolveResult> {
  let cache = caches.get(ctx.state);
  if (cache === undefined) {
    cache = new Map();
    caches.set(ctx.state, cache);
  }
  const now = ctx.deps.clock.mono();
  const hit = cache.get(name);
  if (hit !== undefined && now - hit.at < TTL_MS) return hit.result;
  const result = await resolveCommand(ctx.deps.exec, process.env, name);
  if (result.ok) {
    cache.set(name, { at: now, result });
    return result;
  }
  if (hit !== undefined) {
    ctx.deps.log.warn('command.lookup_failed_using_earlier', { command: name, error: result.error });
    return hit.result;
  }
  return result;
}
