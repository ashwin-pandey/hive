import type { AdapterDeps, AgentAdapter, ClaudeAdapterConfig } from '@orch/core/ports';
import { createCliAdapter } from '../create-cli-adapter';
import { codexDialect } from './dialect';
import { probeCodex } from './probe';

export function createCodexAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter {
  return createCliAdapter('codex', codexDialect, cfg, deps, (req) => probeCodex(cfg, req));
}
