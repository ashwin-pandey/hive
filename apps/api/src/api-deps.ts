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

/** The editable planner prompt (implemented by the engine package, injected here). */
export interface PlannerPromptStore {
  get(): PlannerPromptView;
  set(text: string): Promise<PlannerPromptView>;
  reset(): Promise<PlannerPromptView>;
}
export interface PlannerPromptView { text: string; default_text: string; is_default: boolean; placeholders: string[] }

/** The Standard preset's switches and custom allow rules (implemented by the engine package, injected here). */
export interface PermissionsStore {
  get(): PermissionsView;
  set(input: { disabled_groups: string[]; custom: string[]; default_preset?: 'strict' | 'standard' }): Promise<PermissionsView>;
  reset(): Promise<PermissionsView>;
}
export interface PermissionsView { groups: { id: string; label: string; description: string; rules: string[]; enabled: boolean }[]; custom: string[]; default_preset: 'strict' | 'standard' }

export interface ApiDeps {
  /** Permission switches and custom commands; absent in tests that do not need them. */
  permissions?: PermissionsStore;
  /** Planner prompt editor; absent in tests that do not need it. */
  plannerPrompt?: PlannerPromptStore;
  /** Checks a custom command (an executable or a shell alias); absent in tests that do not need it. */
  resolveCommand?: (name: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  db: Db; engine: EngineApi; clock: Clock; rng: Rng; fs: Fs; log: Logger; timers: Timers; intervals: Intervals;
  config: Config; paths: OrchPaths; graph: PlanGraphOps; broadcaster: Broadcaster;
  /** The per-process token (43 characters). */
  token: string;
  /** false (ORCH_NO_TOKEN=1): the launch token is not required. Host and Origin checks still apply. Default true. */
  tokenRequired?: boolean;
  /** Actual listening port, read on every request by the Host check. */
  getPort(): number;
  /** Directory holding the built console (index.html and assets/); null when there is none. */
  webRoot: string | null;
  version: string;
  schemaVersion: number;
  /** clock.mono() value at process start. */
  startedMono: number;
}
