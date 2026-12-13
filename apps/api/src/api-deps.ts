import type { Clock, Config, Db, EngineApi, Fs, Logger, OrchPaths, Rng, Timers } from '@orch/core/ports';
import type { EventRow, GraphNode, OverlapConflict, OverlapTask } from '@orch/core/types';

/** Repeating timer port (heartbeats, purge). Tests drive it by hand. */
export interface Intervals { setInterval(fn: () => void, ms: number): { clear(): void } }

/** Core graph and overlap functions, injected so that the API package never imports core implementation files. */
export interface PlanGraphOps {
  detectCycles(nodes: ReadonlyArray<GraphNode>): number[][];
  unknownDeps(nodes: ReadonlyArray<GraphNode>): Array<{ n: number; dep: number }>;
  overlapCheck(input: { tasks: OverlapTask[] }): OverlapConflict[];
}

/** In-process fan-out of committed events to open SSE streams. */
export interface Broadcaster {
  publish(row: EventRow): void;
  subscribe(fn: (row: EventRow) => void): () => void;
  /** Number of current subscribers (open streams). */
  count(): number;
}

export interface ApiDeps {
  db: Db; engine: EngineApi; clock: Clock; rng: Rng; fs: Fs; log: Logger; timers: Timers; intervals: Intervals;
  config: Config; paths: OrchPaths; graph: PlanGraphOps; broadcaster: Broadcaster;
  /** The per-process token (43 characters). */
  token: string;
  /** Actual listening port, read on every request by the Host check. */
  getPort(): number;
  /** Directory holding the built console (index.html and assets/); null when there is none. */
  webRoot: string | null;
  version: string;
  schemaVersion: number;
  /** clock.mono() value at process start. */
  startedMono: number;
}
