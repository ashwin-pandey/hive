import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Preset } from '@orch/core/enums';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
// The built-in 'util' pattern in eslint.config.js also matches the local ../util directory (false positive).
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { requestHash } from '../util/hashing';
import { createIdempotencyGate } from './create-idempotency-gate';
import { createRunFlow } from './create-run-flow';

const createRunSchema = z.strictObject({
  repo: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
  base_branch: z.string().min(1).max(200).optional(),
  goal: z.string().min(1).max(8000),
  ticket: z.string().min(1).max(64).nullable().optional(),
  preset: z.enum(Preset).optional(),
});

export function registerRunCreateRoute(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'engine' | 'clock' | 'rng' | 'config' | 'timers'>): void {
  const gate = createIdempotencyGate(deps.timers);
  app.post('/v1/runs', async (request, reply) => {
    const key = request.headers['idempotency-key'];
    if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(key)) {
      throw new ApiError('validation_failed', 'The Idempotency-Key header is required (16 to 64 characters of A-Z a-z 0-9 _ -).', {
        fields: [{ field: 'Idempotency-Key', message: 'Required: 16 to 64 characters from A-Za-z0-9_-.' }],
      });
    }
    const body = parseWith(createRunSchema, request.body);
    const hash = requestHash(request.body);
    const result = await gate.run(key, () => createRunFlow(deps, { body, key, hash }));
    if (result.replay) reply.header('Idempotent-Replay', 'true');
    if (result.runId !== null) reply.header('Location', `/v1/runs/${result.runId}`);
    return reply.status(result.status).type('application/json; charset=utf-8').send(result.bodyText);
  });
}
