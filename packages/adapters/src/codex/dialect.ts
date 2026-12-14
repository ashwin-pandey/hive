import type { ClaudeAdapterConfig } from '@orch/core/ports';
import type { RunDialect } from '../run-dialect';
import { buildArgv } from './build-argv';
import { buildEnv } from './build-env';
import { createCodexNormalizer } from './normalize';

export const DEFAULT_CODEX_BIN = 'codex';
export const codexBin = (cfg: ClaudeAdapterConfig, req: { claudeCommand?: string | null }): string => req.claudeCommand ?? cfg.codexBin ?? DEFAULT_CODEX_BIN;

export const codexDialect: RunDialect = {
  bin: codexBin,
  argv: (req) => buildArgv(req),
  env: (req, cfg) => buildEnv(req, cfg),
  createNormalizer: (req) => createCodexNormalizer(req),
};
