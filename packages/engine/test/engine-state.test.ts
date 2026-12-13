import { describe, it, expect } from 'vitest';
import { createEngineState } from '../src/engine-state';
import type { ProcessOps } from '../src/engine-state';
import {
  EVENT_BATCH_MS, FAILURE_TAIL_CHARS, PR_RETRY_DELAYS_MS, MERGE_ERROR_RETRY_MS, SHUTDOWN_WAIT_MS, REAP_WAIT_MS, CHECKS_COMMIT_RETRIES,
} from '../src/engine-constants';
import type { ApplyResult, EffectFn } from '../src/effect-types';

describe('createEngineState', () => {
  it('returns empty registries and false flags', () => {
    const s = createEngineState();
    expect(s.live.size).toBe(0);
    expect(s.jobs.size).toBe(0);
    expect(s.cancelling.size).toBe(0);
    expect(s.commitRetries.size).toBe(0);
    expect(s.prRetries.size).toBe(0);
    expect(s.mergeHold.size).toBe(0);
    expect(s.shuttingDown).toBe(false);
    expect(s.tickRunning).toBe(false);
    expect(s.tickScheduled).toBe(false);
    expect(s.lastTickMs).toBeNull();
  });

  it('uses the given ProcessOps', () => {
    const proc: ProcessOps = { kill: () => undefined, sleep: async () => undefined };
    expect(createEngineState(proc).proc).toBe(proc);
  });

  it('default proc: kill of a missing pid throws and sleep resolves', async () => {
    const s = createEngineState();
    expect(() => s.proc.kill(2147483646, 0)).toThrow();
    await expect(s.proc.sleep(1)).resolves.toBeUndefined();
  });

  it('two states do not share maps', () => {
    const a = createEngineState();
    const b = createEngineState();
    a.cancelling.add('r-000001');
    expect(b.cancelling.size).toBe(0);
  });
});

describe('constants and types', () => {
  it('has the spec values', () => {
    expect(EVENT_BATCH_MS).toBe(250);
    expect(FAILURE_TAIL_CHARS).toBe(4000);
    expect(PR_RETRY_DELAYS_MS).toEqual([30000, 120000, 600000, 600000, 600000]);
    expect(MERGE_ERROR_RETRY_MS).toBe(10000);
    expect(SHUTDOWN_WAIT_MS).toBe(20000);
    expect(REAP_WAIT_MS).toBe(10000);
    expect(CHECKS_COMMIT_RETRIES).toBe(3);
  });

  it('effect types compile', () => {
    const f: EffectFn = () => undefined;
    const r: ApplyResult = { applied: false, reason: 'cas' };
    expect(typeof f).toBe('function');
    expect(r.applied).toBe(false);
  });
});
