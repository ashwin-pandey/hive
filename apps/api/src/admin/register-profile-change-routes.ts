import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MODEL_ID_PATTERN, PROFILE_ID_PATTERN, ProfileState, Role, isModelForProvider } from '@orch/core/enums';
import type { Profile, ProfileId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
// The bare-builtin pattern `util/*` in eslint.config.js also matches these relative paths (same as admin-views.ts).
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseIdParam } from '../util/parse-id-param';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
import { toApiProfile } from '../views/admin-views';

const patchProfileSchema = z
  .strictObject({
    label: z.string().min(1).max(64).optional(),
    model: z.string().regex(MODEL_ID_PATTERN).optional(),
    roles: z
      .array(z.enum(Role))
      .min(1)
      .refine((r) => new Set(r).size === r.length, { message: 'roles must be unique' })
      .optional(),
    max_parallel: z.number().int().min(1).optional(),
    state: z.enum(ProfileState).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Send at least one property.' });

export function registerProfileChangeRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock'>): void {
  const loadProfile = (raw: unknown): Profile => {
    const id = parseIdParam(raw, PROFILE_ID_PATTERN, 'profileId') as ProfileId;
    const profile = deps.db.read.getProfile(id);
    if (profile === null) throw new ApiError('not_found', `Profile ${id} does not exist.`);
    return profile;
  };

  app.patch('/v1/profiles/:profileId', async (request) => {
    const body = parseWith(patchProfileSchema, request.body);
    const profile = loadProfile((request.params as Record<string, unknown>).profileId);
    if (body.model !== undefined) {
      const provider = deps.db.read.getAccount(profile.account_id)?.provider;
      if (provider !== undefined && !isModelForProvider(provider, body.model)) {
        throw new ApiError('validation_failed', 'The request is invalid.', {
          fields: [{ field: 'model', message: `${body.model} is not a model for provider ${provider}` }],
        });
      }
    }
    if (body.model !== undefined && deps.db.read.getSettings().disallowed_models.includes(body.model)) {
      throw new ApiError('disallowed_model', `The model ${body.model} is disallowed.`, {
        fields: [{ field: 'model', message: `${body.model} is listed in disallowed_models` }],
      });
    }
    if (
      body.label !== undefined &&
      deps.db.read.listProfiles().some((p) => p.id !== profile.id && p.account_id === profile.account_id && p.label === body.label)
    ) {
      throw new ApiError('conflict_state', `A profile labelled "${body.label}" already exists on this account.`);
    }
    const patch: Partial<Profile> = {};
    if (body.label !== undefined) patch.label = body.label;
    if (body.model !== undefined) patch.model = body.model;
    if (body.roles !== undefined) patch.roles = body.roles;
    if (body.max_parallel !== undefined) patch.max_parallel = body.max_parallel;
    if (body.state !== undefined) patch.state = body.state;
    deps.db.tx((t) => {
      t.updateProfile(profile.id, patch);
      t.insertEvent({
        run_id: null,
        task_id: null,
        session_id: null,
        ts: deps.clock.now(),
        kind: 'profile.changed',
        payload: { profile_id: profile.id, account_id: profile.account_id, change: 'updated' },
      });
    });
    return toApiProfile(loadProfile(profile.id));
  });

  app.delete('/v1/profiles/:profileId', async (request, reply) => {
    const profile = loadProfile((request.params as Record<string, unknown>).profileId);
    if (deps.db.read.listSessionsForScheduling().some((s) => s.profile_id === profile.id)) {
      throw new ApiError('conflict_state', 'This profile has sessions; set its state to disabled instead of deleting it.');
    }
    deps.db.tx((t) => {
      t.deleteProfile(profile.id);
      t.insertEvent({
        run_id: null,
        task_id: null,
        session_id: null,
        ts: deps.clock.now(),
        kind: 'profile.changed',
        payload: { profile_id: profile.id, account_id: profile.account_id, change: 'deleted' },
      });
    });
    return reply.status(204).send();
  });
}
