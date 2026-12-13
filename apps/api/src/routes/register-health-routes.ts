import type { FastifyInstance } from 'fastify';
import type { ApiDeps } from '../api-deps';

export function registerHealthRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'clock' | 'engine' | 'version' | 'schemaVersion' | 'startedMono'>): void {
  app.get('/v1/health', async () => ({
    status: 'ok',
    version: deps.version,
    uptime_s: Math.floor((deps.clock.mono() - deps.startedMono) / 1000),
    schema_version: deps.schemaVersion,
  }));

  app.get('/v1/github/status', async () => {
    const s = await deps.engine.githubStatus();
    return { ok: s.ok, message: s.message.trim().slice(0, 500), checked_at: new Date(deps.clock.now()).toISOString() };
  });
}
