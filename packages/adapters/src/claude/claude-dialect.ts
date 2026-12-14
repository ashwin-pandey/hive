import type { RunDialect } from '../run-dialect';
import { buildArgv } from './build-argv';
import { buildEnv } from './build-env';
import { normalizeLine } from './normalize-line';

export const claudeDialect: RunDialect = {
  bin: (cfg, req) => req.claudeCommand ?? cfg.claudeBin,
  argv: (req) => buildArgv(req),
  env: (req, cfg) => buildEnv(req, cfg),
  createNormalizer: () => normalizeLine,
};
