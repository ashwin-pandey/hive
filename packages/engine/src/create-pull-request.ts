import { renderPrBody } from '@orch/git/render-pr-body';
import { renderPrTitle } from '@orch/git/render-pr-title';
import type { Run } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

function storePrUrl(ctx: EngineCtx, run: Run, url: string): void {
  const { db, clock } = ctx.deps;
  db.tx((t) => {
    const stored = t.getRun(run.id);
    if (!stored) return;
    t.updateRun(run.id, stored.state, { pr_url: url, updated_at: clock.now() });
  });
}

export async function createPullRequest(ctx: EngineCtx, run: Run): Promise<{ url: string | null }> {
  const { git, log, db } = ctx.deps;

  const found = async (url: string): Promise<{ url: string }> => {
    storePrUrl(ctx, run, url);
    log.info('pr.found', { run: run.id, url });
    await git.pushRun(run.id);
    return { url };
  };

  const existing = await git.findPr(run.id);
  if (existing) return found(existing.url);

  await git.pushRun(run.id);
  const tasks = db.read.listTasks(run.id).map((t) => ({ n: t.n, title: t.title, phase: t.phase, state: t.state }));
  try {
    const created = await git.createPr(
      run.id,
      renderPrTitle({ ticket: run.ticket, goal: run.goal }),
      renderPrBody({ runId: run.id, goal: run.goal, ticket: run.ticket, base_branch: run.base_branch, tasks }),
    );
    storePrUrl(ctx, run, created.url);
    log.info('pr.created', { run: run.id, url: created.url });
    return { url: created.url };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!/already exists/i.test(message)) throw err;
    const again = await git.findPr(run.id);
    if (!again) throw err;
    storePrUrl(ctx, run, again.url);
    log.info('pr.found', { run: run.id, url: again.url });
    return { url: again.url };
  }
}
