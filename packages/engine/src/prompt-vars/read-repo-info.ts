import { buildOrchEnv } from '@orch/core/build-orch-env';
import type { Run } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';

export interface RepoInfo { files: string[]; readme: string | null; package_json: object | null }

const EXCLUDED_PREFIXES = ['node_modules/', '.git/', 'dist/', 'build/', '.orch/'];
const README_NAMES = ['README.md', 'README', 'readme.md'];
const GIT_TIMEOUT_MS = 60000;

function parseJsonObject(text: string): object | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** Reads the file list, README and package.json of the run's base branch (or of `refOverride`) from the bare mirror. */
export async function readRepoInfo(ctx: EngineCtx, run: Run, refOverride?: string): Promise<RepoInfo> {
  const { mirrorPath } = await ctx.deps.git.ensureBare(run.repo);
  const ref = refOverride ?? 'refs/remotes/origin/' + run.base_branch;
  const env = buildOrchEnv({ processEnv: process.env });
  const gitCall = (args: string[]) =>
    ctx.deps.exec.run(['git', '-C', mirrorPath, ...args], { env, timeoutMs: GIT_TIMEOUT_MS });

  const listing = await gitCall(['ls-tree', '-r', '--name-only', ref]);
  if (listing.exitCode !== 0) {
    throw new Error('git ls-tree failed: ' + listing.stderr.trim());
  }
  const files = listing.stdout
    .split('\n')
    .filter((line) => line !== '' && !EXCLUDED_PREFIXES.some((prefix) => line.startsWith(prefix)))
    .sort();

  let readme: string | null = null;
  for (const name of README_NAMES) {
    const shown = await gitCall(['show', ref + ':' + name]);
    if (shown.exitCode === 0) {
      readme = shown.stdout;
      break;
    }
  }

  let package_json: object | null = null;
  const pkg = await gitCall(['show', ref + ':package.json']);
  if (pkg.exitCode === 0) package_json = parseJsonObject(pkg.stdout);

  return { files, readme, package_json };
}
