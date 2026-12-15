import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { createErrorHandler } from '../errors/error-handler';
import { registerNotFound } from '../errors/register-not-found';
// The built-in 'http' pattern in eslint.config.js also matches the local ../http directory (false positive).
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { registerJsonParser } from '../http/register-json-parser';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { registerCommonHeaders } from '../http/register-common-headers';
import { registerAuthGuard } from '../auth/register-auth-guard';
import { registerConsoleRoutes } from '../routes/register-console-routes';
import { registerHealthRoutes } from '../routes/register-health-routes';
import { registerRunReadRoutes } from '../routes/register-run-read-routes';
import { registerRunControlRoutes } from '../routes/register-run-control-routes';
import { registerRunCreateRoute } from '../runs/register-run-create-route';
import { registerPlanReadRoute } from '../plans/register-plan-read-route';
import { registerPlanWriteRoute } from '../plans/register-plan-write-route';
import { registerPlanFlowRoutes } from '../plans/register-plan-flow-routes';
import { registerTaskReadRoutes } from '../routes/register-task-read-routes';
import { registerTaskControlRoutes } from '../routes/register-task-control-routes';
import { registerTaskRecordRoutes } from '../routes/register-task-record-routes';
import { registerSessionRoutes } from '../routes/register-session-routes';
import { registerMemoryRoute } from '../routes/register-memory-route';
import { registerEventHistoryRoute } from '../routes/register-event-history-route';
import { registerAccountRoutes } from '../admin/register-account-routes';
import { registerAccountChangeRoutes } from '../admin/register-account-change-routes';
import { registerProfileRoutes } from '../admin/register-profile-routes';
import { registerProfileChangeRoutes } from '../admin/register-profile-change-routes';
import { registerSettingsRoutes } from '../admin/register-settings-routes';
import { registerPromptRoutes } from '../admin/register-prompt-routes';
import { registerPermissionsRoutes } from '../admin/register-permissions-routes';
import { registerRepoPolicyRoutes } from '../admin/register-repo-policy-routes';
import { registerStreamRoute } from '../sse/register-stream-route';

/** Builds the Fastify application with all hooks and routes. Does not listen. */
export async function createApp(deps: ApiDeps): Promise<FastifyInstance> {
  const app = Fastify({ genReqId: () => randomUUID(), bodyLimit: 1048576 });

  // Hook order matters: headers, errors, not-found, JSON parsing, then the auth guard.
  // Drain an oversized body before answering 413, so the client does not see a reset while still writing.
  app.addHook('preParsing', async (request, _reply, payload) => {
    const length = Number(request.headers['content-length'] ?? 0);
    if (length > 1048576) {
      await new Promise<void>((resolve) => {
        payload.on('data', () => undefined);
        payload.on('end', resolve);
        payload.on('error', () => resolve());
        payload.on('close', resolve);
      });
      throw new ApiError('payload_too_large', 'The request body is larger than 1 MiB.');
    }
    return payload;
  });
  registerCommonHeaders(app);
  app.setErrorHandler(createErrorHandler(deps.log));
  registerNotFound(app);
  registerJsonParser(app);
  registerAuthGuard(app, { token: deps.token, getPort: deps.getPort, tokenRequired: deps.tokenRequired !== false });

  registerHealthRoutes(app, deps);
  registerRunReadRoutes(app, deps);
  registerRunControlRoutes(app, deps);
  registerRunCreateRoute(app, deps);
  registerPlanReadRoute(app, deps);
  registerPlanWriteRoute(app, deps);
  registerPlanFlowRoutes(app, deps);
  registerTaskReadRoutes(app, deps);
  registerTaskControlRoutes(app, deps);
  registerTaskRecordRoutes(app, deps);
  registerSessionRoutes(app, deps);
  registerMemoryRoute(app, deps);
  registerEventHistoryRoute(app, deps);
  registerAccountRoutes(app, deps);
  registerAccountChangeRoutes(app, deps);
  registerProfileRoutes(app, deps);
  registerProfileChangeRoutes(app, deps);
  registerSettingsRoutes(app, deps);
  registerPromptRoutes(app, deps);
  registerPermissionsRoutes(app, deps);
  registerRepoPolicyRoutes(app, deps);

  const streams = registerStreamRoute(app, deps);
  app.addHook('onClose', async () => {
    streams.shutdown();
  });

  await registerConsoleRoutes(app, deps);
  return app;
}
