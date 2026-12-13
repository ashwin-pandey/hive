import type { EngineCtx } from './engine-state';

export async function acquireLock(
  ctx: EngineCtx,
  ownPid: number,
  serviceName: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { fs, exec, paths } = ctx.deps;
  const file = paths.lockFile();
  let content: string | null = null;
  try {
    content = await fs.readFile(file);
  } catch {
    content = null;
  }
  if (content !== null) {
    const text = content.trim();
    const pid = /^\d+$/.test(text) ? parseInt(text, 10) : NaN;
    if (Number.isInteger(pid) && pid > 0) {
      let alive = true;
      try {
        ctx.state.proc.kill(pid, 0);
      } catch {
        alive = false;
      }
      if (alive) {
        const res = await exec.run(['ps', '-o', 'command=', '-p', String(pid)]);
        if (res.stdout.includes(serviceName)) {
          return { ok: false, message: `orchestrator already running with pid ${pid} (lock file ${file})` };
        }
      }
    }
  }
  await fs.mkdir(file.slice(0, Math.max(file.lastIndexOf('/'), 0)) || '/', { recursive: true });
  await fs.writeFile(file, String(ownPid));
  return { ok: true };
}
