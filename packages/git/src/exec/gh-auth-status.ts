import { ghAuthStatusArgv } from '../argv/gh-auth-status-argv';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function ghAuthStatus(ctx: GitContext): Promise<{ ok: boolean; message: string }> {
  try {
    const r = await runGit(ctx, ghAuthStatusArgv(), { okExit: 'any', timeoutMs: 120000 });
    const text = r.stderr.trim() !== '' ? r.stderr : r.stdout;
    return { ok: r.exitCode === 0, message: text.slice(0, 1000) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: msg.slice(0, 300) };
  }
}
