import type { EngineCtx } from './engine-state';

export async function releaseLock(ctx: EngineCtx): Promise<void> {
  try {
    await ctx.deps.fs.rm(ctx.deps.paths.lockFile(), { force: true });
  } catch {
    // never throws
  }
}
