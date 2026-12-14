import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ACCOUNT_ID_PATTERN, MODEL_ID_PATTERN, Role, isModelForProvider } from '@orch/core/enums';
import type { AccountId, Profile, ProfileId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
// The bare-builtin pattern `util/*` in eslint.config.js also matches these relative paths.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { makeId } from '../util/make-id';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseIdParam } from '../util/parse-id-param';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parsePage } from '../util/parse-page';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
import { toApiProfile } from '../views/admin-views';

const createProfileSchema = z.strictObject({
  label: z.string().min(1).max(64),
  model: z.string().regex(MODEL_ID_PATTERN),
  roles: z.array(z.enum(Role)).min(1).refine((r) => new Set(r).size === r.length, { message: 'roles must be unique' }),
  max_parallel: z.number().int().min(1).optional(),
});

export function registerProfileRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock' | 'rng' | 'config'>): void {
  const loadAccountId = (raw: unknown): AccountId => {
    const id = parseIdParam(raw, ACCOUNT_ID_PATTERN, 'accountId') as AccountId;
    if (deps.db.read.getAccount(id) === null) throw new ApiError('not_found', `Account ${id} does not exist.`);
    return id;
  };

  app.get('/v1/accounts/:accountId/profiles', async (request) => {
    const accountId = loadAccountId((request.params as Record<string, unknown>).accountId);
    const page = deps.db.read.pageProfiles(accountId, parsePage(request.query as Record<string, unknown>));
    return { items: page.items.map(toApiProfile), total: page.total, limit: page.limit, offset: page.offset };
  });

  app.post('/v1/accounts/:accountId/profiles', async (request, reply) => {
    const body = parseWith(createProfileSchema, request.body);
    const accountId = loadAccountId((request.params as Record<string, unknown>).accountId);
    const provider = deps.db.read.getAccount(accountId)!.provider;
    if (!isModelForProvider(provider, body.model)) {
      throw new ApiError('validation_failed', 'The request is invalid.', {
        fields: [{ field: 'model', message: `${body.model} is not a model for provider ${provider}` }],
      });
    }
    if (deps.db.read.getSettings().disallowed_models.includes(body.model)) {
      throw new ApiError('disallowed_model', `The model ${body.model} is disallowed.`, {
        fields: [{ field: 'model', message: `${body.model} is listed in disallowed_models` }],
      });
    }
    if (deps.db.read.listProfiles().some((p) => p.account_id === accountId && p.label === body.label)) {
      throw new ApiError('conflict_state', `A profile labelled "${body.label}" already exists on this account.`);
    }
    const id = makeId('pf_', 6, deps.rng, (c) => deps.db.read.getProfile(c as ProfileId) !== null) as ProfileId;
    const now = deps.clock.now();
    const profile: Profile = {
      id,
      account_id: accountId,
      label: body.label,
      model: body.model,
      roles: body.roles,
      max_parallel: body.max_parallel ?? deps.config.accounts.default_max_parallel,
      state: 'active',
      created_at: now,
    };
    deps.db.tx((t) => {
      t.insertProfile(profile);
      t.insertEvent({
        run_id: null,
        task_id: null,
        session_id: null,
        ts: now,
        kind: 'profile.changed',
        payload: { profile_id: id, account_id: accountId, change: 'created' },
      });
    });
    return reply.status(201).header('Location', `/v1/profiles/${id}`).send(toApiProfile(profile));
  });
}
