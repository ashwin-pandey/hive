import type { EngineCtx } from '../engine-state';

/**
 * The universal instructions text: the file <home>/universal.md when it exists, otherwise the packaged default.
 */
export async function loadUniversal(ctx: EngineCtx): Promise<string> {
  const { fs, paths, universalDefault } = ctx.deps;
  const file = paths.universalFile();
  if (await fs.exists(file)) return fs.readFile(file);
  return universalDefault;
}
