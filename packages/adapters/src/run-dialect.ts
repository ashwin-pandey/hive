import type { AdapterDeps, ClaudeAdapterConfig, RunRequest, SessionEvent } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';
import type { SummaryAccumulator } from './claude/new-summary';

/** Everything that differs between agent CLIs. The run machinery (spawn, framing, timeout, cancel, raw capture) is shared. */
export interface RunDialect {
  /** Executable to start. req.claudeCommand (the account's custom command) wins over the provider default. */
  bin(cfg: ClaudeAdapterConfig, req: RunRequest): string;
  argv(req: RunRequest, cfg: ClaudeAdapterConfig): Argv;
  env(req: RunRequest, cfg: ClaudeAdapterConfig): Record<string, string>;
  /** Runs synchronously just before spawn, for example to write a policy file. A throw becomes spawn_error. */
  prepare?(req: RunRequest, cfg: ClaudeAdapterConfig): void;
  /** One stateful parser per session: parsed stdout JSON line to events (and it folds them into the summary). */
  createNormalizer(req: RunRequest): (parsed: unknown, acc: SummaryAccumulator) => SessionEvent[];
  /** Runs after the process exited, before the session finishes. Events it returns are added to the summary. Must not throw. */
  afterRun?(req: RunRequest, cfg: ClaudeAdapterConfig, deps: AdapterDeps): Promise<SessionEvent[]>;
}
