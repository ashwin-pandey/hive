import { detectTestCommand } from '@orch/core/prompts/detect-test-command';
import type { Run } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import type { RepoInfo } from './read-repo-info';

/** Fast test command: repo policy, then the fast_test setting, then detection from the repo files. */
export function resolveFastTest(
  ctx: EngineCtx,
  run: Run,
  info: RepoInfo,
): { ok: true; argv: string[]; source: string } | { ok: false; error: string } {
  const policyArgv = ctx.deps.db.read.getRepoPolicy(run.repo)?.test_argv ?? null;
  if (policyArgv !== null) return { ok: true, argv: policyArgv, source: 'repo_policy' };

  const settingArgv = ctx.deps.db.read.getSettings().fast_test;
  if (settingArgv !== null) return { ok: true, argv: settingArgv, source: 'setting' };

  return detectTestCommand(info.files, info.package_json);
}
