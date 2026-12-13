import Fastify from 'fastify';
import { createErrorHandler } from '../../src/errors/error-handler';

/** A bare Fastify instance with the API error handler and the given route registrations (no auth, no headers hooks). Request ids are 'req-test'. */
export async function makeRouteApp(deps: any, ...registers: Array<(app: any, deps: any) => unknown>): Promise<any> {
  const app = Fastify({ genReqId: () => 'req-test', bodyLimit: 1048576 });
  app.setErrorHandler(createErrorHandler(deps.log));
  for (const register of registers) await register(app, deps);
  await app.ready();
  return app;
}
