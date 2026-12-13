import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, T0 } from '../../src/testing/seed';
import { clearNeedsReason } from '../../src/effects/clear-needs-reason';
import { clearPauseReason } from '../../src/effects/clear-pause-reason';
import { setFinishedAt } from '../../src/effects/set-finished-at';

describe('simple patch effects', () => {
  it('clearNeedsReason, clearPauseReason, setFinishedAt', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'blocked' });
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t); clearNeedsReason(a); expect(a.patch).toEqual({ needs_reason: null });
      const b = makeEffectCtx(env, t, { machine: 'run' }); clearPauseReason(b); expect(b.patch).toEqual({ pause_reason: null });
      const c = makeEffectCtx(env, t, { machine: 'run' }); setFinishedAt(c); expect(c.patch).toEqual({ finished_at: T0 });
    });
    expect(env.db.tables.events.length).toBe(0);
  });
});
