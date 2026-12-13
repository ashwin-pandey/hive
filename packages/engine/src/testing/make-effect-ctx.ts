import type { Tx } from '@orch/core/ports';
import type { ApplyOpts, ApplyResult, EffectCtx, NestedApply } from '../effect-types';
import type { NestedCall, TestEnv } from './test-env';

/**
 * Builds an EffectCtx for effect tests. Defaults point at r-000001 and its task r-000001.t1
 * (null when those rows are not seeded). `apply` records every nested call in `env.nested`.
 */
export function makeEffectCtx(env: TestEnv, t: Tx, over: Partial<EffectCtx> = {}): EffectCtx {
  const record = (
    kind: NestedCall['kind'],
    id: string,
    event: string,
    o: ApplyOpts<string, unknown>,
    later: boolean,
  ): ApplyResult => {
    env.nested.push({ kind, id, event, expected_from: o.expected_from, params: o.params, later });
    return { applied: true, from: o.expected_from, to: o.expected_from, post: [] };
  };

  const apply: NestedApply = {
    task: (id, event, o) => record('task', id, event, o, false),
    run: (id, event, o) => record('run', id, event, o, false),
    session: (id, event, o) => record('session', id, event, o, false),
    later: {
      task: async (id, event, o) => record('task', id, event, o, true),
      run: async (id, event, o) => record('run', id, event, o, true),
      session: async (id, event, o) => record('session', id, event, o, true),
    },
  };

  return {
    t,
    ctx: env.ctx,
    machine: 'task',
    event: 'test_event',
    suffix: null,
    task: t.getTask('r-000001.t1'),
    run: t.getRun('r-000001'),
    session: null,
    patch: {},
    params: {},
    now: env.clock.now(),
    post: [],
    apply,
    ...over,
  };
}
