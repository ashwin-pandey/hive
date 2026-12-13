import type { FastifyInstance } from 'fastify';
import { readFile } from 'node:fs/promises';
import { ApiError } from '../errors/api-error';

/**
 * Serves the OpenAPI document text at GET /v1/openapi.yaml.
 * The packaged document is JSON, which is valid YAML 1.2, so the text is served unchanged.
 * Authentication is handled by the global auth guard, not here.
 */
export function registerOpenApiRoute(app: FastifyInstance, deps: { openapiPath: string }): void {
  app.get('/v1/openapi.yaml', async (_request, reply) => {
    let text: string;
    try {
      text = await readFile(deps.openapiPath, 'utf8');
    } catch {
      throw new ApiError('not_found', 'The OpenAPI document is not installed.');
    }
    return reply.status(200).header('Content-Type', 'application/yaml; charset=utf-8').send(text);
  });
}
