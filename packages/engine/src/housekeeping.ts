import { RunState } from '@orch/core/enums';
import type { Run } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function housekeeping(ctx: EngineCtx): Promise<void> {
  const { db, fs, paths, config, clock, log } = ctx.deps;
  const now = clock.now();
  try {
    const cutoff = now - config.retention.idempotency_hours * 3600000;
    db.tx((t) => {
      t.deleteIdempotencyBefore(cutoff);
    });
  } catch (e) {
    log.error('job.error', { job: 'housekeeping', error: errText(e) });
  }
  const logCutoff = now - config.retention.log_days * 86400000;
  let runs: Run[] = [];
  try {
    runs = db.read.listRuns([...RunState]);
  } catch (e) {
    log.error('job.error', { job: 'housekeeping', error: errText(e) });
  }
  for (const run of runs) {
    const dir = paths.logDir(run.id);
    let names: string[] = [];
    try {
      names = await fs.readdir(dir);
    } catch {
      names = [];
    }
    for (const name of names) {
      const p = `${dir}/${name}`;
      try {
        const st = await fs.stat(p);
        if (st.mtimeMs < logCutoff) await fs.rm(p, { force: true });
      } catch (e) {
        log.error('job.error', { job: 'housekeeping', error: errText(e) });
      }
    }
  }
}
