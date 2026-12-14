import { dirname } from 'node:path';
import type { Config } from '@orch/core/ports';
import { makeOrchPaths } from '@orch/core/make-orch-paths';
import { createNodePorts } from '@orch/engine/node-ports/create-node-ports';
import { createLogfmtLogger } from '@orch/engine/node-ports/create-logfmt-logger';
import { loadConfig } from '@orch/engine/node-ports/load-config';
import { createServices } from './main/create-services';
import { startServer } from './app/start-server';

export interface MainHandle { port: number; stop(): Promise<void> }

export async function runMain(a: { env: Record<string, string | undefined>; repoRoot: string; print(line: string): void }): Promise<MainHandle> {
  const { env, repoRoot, print } = a;
  const ports = createNodePorts();
  const defaults = JSON.parse(await ports.fs.readFile(repoRoot + '/packages/core/src/config.defaults.json')) as Config;
  const loaded = await loadConfig({ fs: ports.fs, env, defaults, homeDir: env.HOME ?? '/' });
  let config: Config = loaded;
  if (env.ORCH_PORT !== undefined) {
    const raw = env.ORCH_PORT;
    if (!/^[0-9]+$/.test(raw) || Number(raw) > 65535) throw new Error('ORCH_PORT must be an integer from 0 to 65535');
    config = { ...loaded, server: { ...loaded.server, port: Number(raw) } };
  }

  const paths = makeOrchPaths(config.home);
  const logFile = paths.orchestratorLog();
  await ports.fs.mkdir(dirname(logFile), { recursive: true });
  let chain: Promise<void> = Promise.resolve();
  const write = (line: string): void => {
    const text = line + '\n';
    chain = chain.then(() => ports.fs.appendFile(logFile, text)).catch(() => undefined);
  };
  const log = createLogfmtLogger({ clock: ports.clock, level: config.log.level, write });

  const processEnv: Record<string, string | undefined> = {
    PATH: env.PATH ?? '/usr/bin:/bin',
    HOME: env.HOME ?? config.home,
  };
  if (env.USER !== undefined) processEnv.USER = env.USER;
  if (env.TMPDIR !== undefined) processEnv.TMPDIR = env.TMPDIR;

  const webDist = repoRoot + '/apps/web/dist';
  const services = await createServices({
    config, ...ports, log, processEnv,
    execDir: dirname(process.execPath),
    claudeBin: env.ORCH_CLAUDE_BIN ?? '/usr/local/bin/claude',
    ...(env.ORCH_ANTIGRAVITY_BIN !== undefined ? { antigravityBin: env.ORCH_ANTIGRAVITY_BIN } : {}),
    ...(env.ORCH_CODEX_BIN !== undefined ? { codexBin: env.ORCH_CODEX_BIN } : {}),
    // Local use needs no launch token; real authentication replaces it before deployment.
    // ORCH_REQUIRE_TOKEN=1 turns the per-process token back on.
    tokenRequired: env.ORCH_REQUIRE_TOKEN === '1',
    scenariosDir: repoRoot + '/packages/adapters/fixtures/fake-scenarios',
    promptsDir: repoRoot + '/packages/engine/prompts',
    specPath: repoRoot + '/docs/foundation/prompt-spec.md',
    webRoot: (await ports.fs.exists(webDist)) ? webDist : null,
    openapiPath: repoRoot + '/packages/contract/openapi.json',
    version: '0.1.0',
  });

  let started: { port: number; stop(): Promise<void> };
  try {
    started = await startServer({ app: services.app, deps: services.deps, print });
  } catch (err) {
    services.store.close();
    throw err;
  }
  services.setPort(started.port);
  return {
    port: started.port,
    async stop(): Promise<void> {
      await started.stop();
      services.store.close();
    },
  };
}
