import type { AdapterDeps, AgentAdapter, ClaudeAdapterConfig } from '@orch/core/ports';
import { createCliAdapter } from '../create-cli-adapter';
import { antigravityDialect } from './dialect';
import { listAntigravityModels } from './list-models';
import { probeAntigravity } from './probe';

export function createAntigravityAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter {
  return createCliAdapter('antigravity', antigravityDialect, cfg, deps, (req) => probeAntigravity(cfg, null, req), (req) => listAntigravityModels(cfg, req));
}
