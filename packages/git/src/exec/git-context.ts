import type { GitFaultPoint, GitOpsDeps, OrchPaths } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';

export interface GitContext {
  deps: GitOpsDeps;
  paths: OrchPaths;
  orchEnv: Record<string, string>;
  agentEnv(): Record<string, string>;
  withMirrorLock<T>(mirror: string, fn: () => Promise<T>): Promise<T>;
  withRunLock<T>(runId: string, fn: () => Promise<T>): Promise<T>;
  sleep(ms: number): Promise<void>;
  fault(point: GitFaultPoint): void;
  remoteUrl(repo: string): string;
  runInfo(runId: RunId): Promise<{ repo: string; base_branch: string; mirror: string }>;
}
