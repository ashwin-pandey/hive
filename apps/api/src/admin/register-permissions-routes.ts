import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';

const putSchema = z.strictObject({ disabled_groups: z.array(z.string().max(60)).max(50), custom: z.array(z.string().max(300)).max(50), default_preset: z.enum(['strict', 'standard']).optional() });

/** The Standard preset's switches and the person's own allow rules. */
export function registerPermissionsRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'permissions'>): void {
  const store = () => {
    if (deps.permissions === undefined) throw new ApiError('not_found', 'Permissions are not available.');
    return deps.permissions;
  };

  app.get('/v1/permissions', async () => store().get());

  app.put('/v1/permissions', async (request) => {
    const parsed = putSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError('validation_failed', 'The request is invalid.', { fields: [{ field: 'custom', message: 'Send {"disabled_groups": [...], "custom": [...]}.' }] });
    }
    try {
      const { disabled_groups, custom, default_preset } = parsed.data;
      return await store().set({ disabled_groups, custom, ...(default_preset !== undefined ? { default_preset } : {}) });
    } catch (e) {
      if (e instanceof Error && e.name === 'PermissionsError') {
        throw new ApiError('validation_failed', 'The permissions are not valid.', { fields: [{ field: (e as Error & { field?: string }).field ?? 'custom', message: e.message }] });
      }
      throw e;
    }
  });

  app.delete('/v1/permissions', async () => store().reset());
}
