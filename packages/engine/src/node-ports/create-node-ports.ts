import type { Clock, Exec, Fs, Rng } from '@orch/core/ports';
import { createNodeExec } from '@orch/git/exec/node-exec';
import { createNodeFs } from '@orch/git/exec/node-fs';
import { createNodeClock } from './create-node-clock';
import { createNodeRng } from './create-node-rng';
import { createNodeTimers, type NodeTimers } from './create-node-timers';

export interface NodePorts {
  clock: Clock;
  rng: Rng;
  fs: Fs;
  exec: Exec;
  timers: NodeTimers;
  sleep(ms: number): Promise<void>;
}

/**
 * Every real port the service needs, in one call.
 * `sleep` looks up the global `setTimeout` at call time so test fake timers apply.
 */
export function createNodePorts(): NodePorts {
  return {
    clock: createNodeClock(),
    rng: createNodeRng(),
    fs: createNodeFs(),
    exec: createNodeExec(),
    timers: createNodeTimers(),
    sleep(ms: number): Promise<void> {
      return new Promise((resolve) => {
        setTimeout(resolve, ms);
      });
    },
  };
}
