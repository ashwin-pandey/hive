import type { FastifyInstance } from 'fastify';
import type { Clock, Config, EngineApi, Exec, Fs, Logger, Rng } from '@orch/core/ports';
import { makeOrchPaths } from '@orch/core/make-orch-paths';
import { detectCycles } from '@orch/core/scheduler/detect-cycles';
import { unknownDeps } from '@orch/core/scheduler/unknown-deps';
import { overlapCheck } from '@orch/core/scheduler/overlap-check';
import { createDb, type StoreDb } from '@orch/store/create-db';
import { createEngine } from '@orch/engine/create-engine';
import { composeEngineDeps } from '@orch/engine/node-ports/compose-engine-deps';
import { loadPromptData } from '@orch/engine/node-ports/load-prompt-data';
import { createPlannerPromptStore } from '@orch/engine/planner-prompt-store';
import { createPermissionsStore } from '@orch/engine/permissions-store';
import { resolveCommand } from '@orch/engine/resolve-command';
import type { NodeTimers } from '@orch/engine/node-ports/create-node-timers';
import type { ApiDeps } from '../api-deps';
import { createApp } from '../app/create-app';
import { createBroadcaster } from '../sse/create-broadcaster';
import { wrapDbWithBroadcast } from '../sse/wrap-db-with-broadcast';
import { generateToken } from '../auth/token';
import { registerOpenApiRoute } from '../routes/register-openapi-route';

export interface ServicesArgs {
  config: Config; clock: Clock; rng: Rng; fs: Fs; exec: Exec; log: Logger; timers: NodeTimers; sleep(ms: number): Promise<void>;
  processEnv: Record<string, string | undefined>; execDir: string; claudeBin: string; antigravityBin?: string; codexBin?: string; tokenRequired?: boolean; scenariosDir: string;
  promptsDir: string; specPath: string; webRoot: string | null; openapiPath: string; version: string;
}

export interface Services { app: FastifyInstance; deps: ApiDeps; engine: EngineApi; store: StoreDb; token: string; setPort(port: number): void; close(): Promise<void> }

export async function createServices(a: ServicesArgs): Promise<Services> {
  const { config, clock, rng, fs, exec, log, timers, sleep } = a;
  const paths = makeOrchPaths(config.home);
  await fs.mkdir(config.home, { recursive: true });
  // Adapters run their version, usage and model listings from here; a missing folder makes the spawn fail with ENOENT.
  await fs.mkdir(config.home + '/scratch', { recursive: true });
  const store = createDb(config.home + '/orch.db');
  try {
    const broadcaster = createBroadcaster();
    const db = wrapDbWithBroadcast(store, broadcaster);
    const prompts = await loadPromptData({ fs, promptsDir: a.promptsDir, specPath: a.specPath });
    const plannerPrompt = await createPlannerPromptStore({ fs, home: config.home, data: prompts.data, warn: (m) => log.warn('prompt.override_ignored', { message: m }) });
    const permissions = await createPermissionsStore({ fs, home: config.home, warn: (m) => log.warn('permissions.override_ignored', { message: m }) });
    const engineDeps = composeEngineDeps({
      permissions: () => permissions.settings(),
      db, clock, rng, fs, exec, log, timers, sleep, config, paths,
      claudeBin: a.claudeBin, ...(a.antigravityBin !== undefined ? { antigravityBin: a.antigravityBin } : {}), ...(a.codexBin !== undefined ? { codexBin: a.codexBin } : {}), scenariosDir: a.scenariosDir, scratchDir: config.home + '/scratch',
      processEnv: a.processEnv, execDir: a.execDir, prompts,
    });
    const engine = createEngine(engineDeps);
    const token = generateToken();
    let port = config.server.port;
    const deps: ApiDeps = {
      db, engine, clock, rng, fs, log, timers, intervals: timers, config, paths, plannerPrompt, permissions,
      resolveCommand: async (name) => { const r = await resolveCommand(exec, a.processEnv, name); return r.ok ? { ok: true } : r; },
      graph: { detectCycles, unknownDeps, overlapCheck }, broadcaster, token, tokenRequired: a.tokenRequired !== false,
      getPort: () => port, webRoot: a.webRoot, version: a.version, schemaVersion: 1, startedMono: clock.mono(),
    };
    const app = await createApp(deps);
    registerOpenApiRoute(app, { openapiPath: a.openapiPath });
    return {
      app, deps, engine, store, token,
      setPort(p: number): void { port = p; },
      async close(): Promise<void> {
        await app.close();
        store.close();
      },
    };
  } catch (err) {
    store.close();
    throw err;
  }
}
