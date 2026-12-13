import type { EngineCtx } from '../engine-state';

/** Reports whether `gh` is authenticated. Delegates to GitOps.ghAuthStatus. */
export async function githubStatus(ctx: EngineCtx): Promise<{ ok: boolean; message: string }> {
  return ctx.deps.git.ghAuthStatus();
}
