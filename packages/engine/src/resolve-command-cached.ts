import type { EngineCtx } from './engine-state';
import { resolveCommand } from './resolve-command';
import type { ResolveResult } from './resolve-command';

const TTL_MS = 60000;
const caches = new WeakMap<object, Map<string, { at: number; result: ResolveResult }>>();

/** resolveCommand with a one-minute memory per engine, so a run that starts many sessions asks the shell once. Failures are not kept. */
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
  if (result.ok) cache.set(name, { at: now, result });
  return result;
}
