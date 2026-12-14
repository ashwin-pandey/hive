import { detectTestCommand } from '@orch/core/prompts/detect-test-command';
import type { Run } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { readRepoInfo } from './prompt-vars/read-repo-info';

/**
 * A new-project run starts with a placeholder fast test. Once a task branch carries a real test command
 * (the scaffold task), switch the run to it and keep it. Best effort: any failure keeps the placeholder.
 */
export async function upgradeBootstrapFastTest(ctx: EngineCtx, run: Run, ref: string): Promise<string[]> {
  const current = run.fast_test ?? [];
  try {
    const info = await readRepoInfo(ctx, run, ref);
    const found = detectTestCommand(info.files, info.package_json);
    if (!found.ok) return current;
    ctx.deps.db.tx((t) => {
      const stored = t.getRun(run.id);
      if (stored) t.updateRun(run.id, stored.state, { fast_test: found.argv, updated_at: ctx.deps.clock.now() });
    });
    ctx.deps.log.info('fast_test.upgraded', { run: run.id, source: found.source });
    return found.argv;
  } catch (e) {
    ctx.deps.log.warn('fast_test.upgrade_failed', { run: run.id, error: e instanceof Error ? e.message : String(e) });
    return current;
  }
}
