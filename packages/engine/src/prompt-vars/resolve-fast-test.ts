import { detectTestCommand } from '@orch/core/prompts/detect-test-command';
import type { Run } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import type { RepoInfo } from './read-repo-info';

/** Placeholder fast test of a brand-new project: it passes on any clean tree, until the scaffold task brings a real test command. */
export const BOOTSTRAP_FAST_TEST: string[] = ['git', 'diff', '--check'];

export function isBootstrapFastTest(argv: readonly string[] | null): boolean {
  return argv !== null && argv.length === BOOTSTRAP_FAST_TEST.length && argv.every((a, i) => a === BOOTSTRAP_FAST_TEST[i]);
}

const DOC_ROOT_FILES = /^(readme(\.[a-z]+)?|license(\.[a-z]+)?|licence(\.[a-z]+)?|\.gitignore|\.gitattributes|\.editorconfig|\.gitkeep|code_of_conduct\.md|contributing\.md)$/i;

/** True when the repository has no source or project files yet: nothing, or only a README, license, ignore files and docs. */
export function isNewProject(files: readonly string[]): boolean {
  return files.every((f) => DOC_ROOT_FILES.test(f) || f.startsWith('docs/') || /(^|\/)\.gitkeep$/.test(f));
}

/** Fast test command: repo policy, then the fast_test setting, then detection from the repo files, then the new-project placeholder. */
export function resolveFastTest(
  ctx: EngineCtx,
  run: Run,
  info: RepoInfo,
): { ok: true; argv: string[]; source: string } | { ok: false; error: string } {
  const policyArgv = ctx.deps.db.read.getRepoPolicy(run.repo)?.test_argv ?? null;
  if (policyArgv !== null) return { ok: true, argv: policyArgv, source: 'repo_policy' };

  const settingArgv = ctx.deps.db.read.getSettings().fast_test;
  if (settingArgv !== null) return { ok: true, argv: settingArgv, source: 'setting' };

  const detected = detectTestCommand(info.files, info.package_json);
  if (detected.ok) return detected;
  if (isNewProject(info.files)) return { ok: true, argv: [...BOOTSTRAP_FAST_TEST], source: 'bootstrap' };
  return detected;
}
