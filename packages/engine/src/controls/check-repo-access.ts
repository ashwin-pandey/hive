import type { EngineCtx } from '../engine-state';

const WHY: Record<string, string> = {
  repo_not_found: 'GitHub says the repository was not found. Check the owner and name, and that the active gh account can see it (a private repository is invisible to the wrong account).',
  auth: 'GitHub refused the login. Run gh auth status, then gh auth switch or gh auth login for an account with access.',
  network: 'GitHub could not be reached. Check the network and retry.',
  timeout: 'GitHub did not answer in time. Retry.',
};

/** Whether the repository can be read with the active gh login, with a plain-words reason when it cannot. */
export async function checkRepoAccess(ctx: EngineCtx, repo: string): Promise<{ ok: true } | { ok: false; kind: string; message: string }> {
  try {
    await ctx.deps.git.checkRepoAccess(repo);
    return { ok: true };
  } catch (error) {
    const kind = (error as { kind?: unknown } | null)?.kind;
    const k = typeof kind === 'string' ? kind : 'unknown';
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, kind: k, message: WHY[k] ?? `The repository could not be read: ${detail.slice(0, 200)}` };
  }
}
