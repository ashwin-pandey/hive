import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';

const putSchema = z.strictObject({ text: z.string() });

/** The planner prompt: read it, save an edit, go back to the default. */
export function registerPromptRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'plannerPrompt'>): void {
  const store = () => {
    if (deps.plannerPrompt === undefined) throw new ApiError('not_found', 'The planner prompt is not available.');
    return deps.plannerPrompt;
  };

  app.get('/v1/prompts/planner', async () => store().get());

  app.put('/v1/prompts/planner', async (request) => {
    const parsed = putSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError('validation_failed', 'The request is invalid.', { fields: [{ field: 'text', message: 'Send {"text": "..."}.' }] });
    }
    try {
      return await store().set(parsed.data.text);
    } catch (e) {
      if (e instanceof Error && e.name === 'PlannerPromptError') {
        throw new ApiError('validation_failed', 'The prompt is not valid.', { fields: [{ field: 'text', message: e.message }] });
      }
      throw e;
    }
  });

  app.delete('/v1/prompts/planner', async () => store().reset());
}
