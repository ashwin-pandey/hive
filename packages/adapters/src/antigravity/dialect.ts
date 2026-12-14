import type { AgentAdapter, ClaudeAdapterConfig } from '@orch/core/ports';
import type { RunDialect } from '../run-dialect';
import { buildArgv } from './build-argv';
import { buildEnv } from './build-env';
import { createAntigravityNormalizer } from './normalize';
import { parseAgyUsage, runAgyUsage } from './usage';

export const DEFAULT_ANTIGRAVITY_BIN = 'agy';
const bin = (cfg: ClaudeAdapterConfig, req: { claudeCommand?: string | null }): string => req.claudeCommand ?? cfg.antigravityBin ?? DEFAULT_ANTIGRAVITY_BIN;

export const antigravityDialect: RunDialect = {
  bin,
  argv: (req) => buildArgv(req),
  env: (req, cfg) => buildEnv(req, cfg),
  createNormalizer: (req) => createAntigravityNormalizer(req),
  async afterRun(req, cfg) {
    if (req.rawLogPath === '') return []; // probes skip the quota lookup
    const usage = await runAgyUsage(bin(cfg, req), buildEnv({ ...req, env: {} }, cfg), cfg.scratchDir, 15000, { args: req.commandArgs ?? [], env: req.commandEnv ?? {} });
    if (!usage.ok) return [];
    const ev = parseAgyUsage(usage.text, req.model);
    return ev === null ? [] : [ev];
  },
};

export type { AgentAdapter };
