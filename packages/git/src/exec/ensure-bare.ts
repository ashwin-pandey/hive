import { dirname } from 'node:path';
import { bareInitArgv } from '../argv/bare-init-argv';
import { bareProbeArgv } from '../argv/bare-probe-argv';
import { remoteAddArgv } from '../argv/remote-add-argv';
import { remoteGetUrlArgv } from '../argv/remote-get-url-argv';
import { remoteSetUrlArgv } from '../argv/remote-set-url-argv';
import { unsetFetchRefspecArgv } from '../argv/unset-fetch-refspec-argv';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import { GitError } from '../git-error';
import { validateRepo } from '../validate/validate-repo';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function ensureBare(ctx: GitContext, repo: string): Promise<{ mirrorPath: string }> {
  validateRepo(repo);
  const M = ctx.paths.mirrorDir(repo);
  const URL = ctx.remoteUrl(repo);
  const fs = ctx.deps.fs;
  return ctx.withMirrorLock(M, async () => {
    let healthy = false;
    try {
      const probe = await runGit(ctx, bareProbeArgv(M));
      healthy = probe.stdout.trim() === 'true';
    } catch (e) {
      if (!(e instanceof GitError && (e.kind === 'unknown' || e.kind === 'repo_not_found'))) throw e;
    }
    if (!healthy) {
      if (await fs.exists(M)) await fs.rm(M, { recursive: true, force: true });
      await fs.mkdir(dirname(M), { recursive: true });
      await runGit(ctx, bareInitArgv(M));
      ctx.fault('ensureBare.afterInit');
    }

    const got = await runGit(ctx, remoteGetUrlArgv(M), { okExit: [2] });
    if (got.exitCode === 2) {
      await runGit(ctx, remoteAddArgv(M, URL));
    } else if (got.stdout.trim() !== URL) {
      await runGit(ctx, remoteSetUrlArgv(M, URL));
    }
    ctx.fault('ensureBare.afterRemote');

    await runGit(ctx, unsetFetchRefspecArgv(M), { okExit: [5] });

    const E = M + '/info/exclude';
    let content = '';
    try {
      content = await fs.readFile(E);
    } catch {
      content = '';
    }
    const lines = content.split('\n');
    const missing = ['.orch/', '.claude/'].filter((entry) => !lines.includes(entry));
    if (missing.length > 0) {
      let text = content;
      if (text !== '' && !text.endsWith('\n')) text += '\n';
      for (const entry of missing) text += entry + '\n';
      await fs.mkdir(M + '/info', { recursive: true });
      await fs.writeFile(E + '.tmp', text);
      await fs.rename(E + '.tmp', E);
    }

    await runGit(ctx, worktreePruneArgv(M));
    return { mirrorPath: M };
  });
}
