import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Provider } from '@orch/core/enums';
import type { Account, AccountId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
// The bare-builtin pattern `util/*` in eslint.config.js also matches these relative paths.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { makeId } from '../util/make-id';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parsePage } from '../util/parse-page';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
import { toApiAccount } from '../views/admin-views';
import { checkCommand, commandSchema } from './command-schema';

const createAccountSchema = z.strictObject({
  provider: z.enum(Provider),
  label: z.string().min(1).max(64),
  max_sessions_per_5h: z.number().int().min(1).nullable().optional(),
  command: commandSchema.nullable().optional(),
});

export function registerAccountRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock' | 'rng' | 'fs' | 'paths' | 'config' | 'resolveCommand' | 'engine'>): void {
  app.get('/v1/accounts', async (request) => {
    const page = deps.db.read.pageAccounts(parsePage(request.query as Record<string, unknown>));
    return { items: page.items.map(toApiAccount), total: page.total, limit: page.limit, offset: page.offset };
  });

  // The models the account's CLI offers. A CLI that cannot say is not an error: the page falls back to suggestions.
  app.get('/v1/accounts/:accountId/models', async (request) => {
    const id = (request.params as { accountId: string }).accountId as AccountId;
    if (deps.db.read.getAccount(id) === null) throw new ApiError('not_found', 'No such account.');
    const r = await deps.engine.listAccountModels(id);
    if (r.ok) return { source: r.source, models: r.models, message: null };
    return { source: 'unavailable', models: [], message: r.message };
  });

  app.post('/v1/accounts', async (request, reply) => {
    const body = parseWith(createAccountSchema, request.body);
    if (deps.db.read.listAccounts().some((a) => a.label === body.label)) {
      throw new ApiError('conflict_state', `An account labelled "${body.label}" already exists.`);
    }
    await checkCommand(deps, body.provider, body.command);
    const id = makeId('a_', 6, deps.rng, (c) => deps.db.read.getAccount(c as AccountId) !== null) as AccountId;
    // The folder name says which CLI's login lives in it. Claude and the fake provider keep the original `claude`.
    const folder = body.provider === 'antigravity' || body.provider === 'codex' ? body.provider : null;
    const configDir = folder === null ? deps.paths.accountConfigDir(id) : deps.paths.accountConfigDir(id).replace(/\/claude$/, '/' + folder);
    await deps.fs.mkdir(configDir, { recursive: true });
    const now = deps.clock.now();
    const account: Account = {
      id,
      provider: body.provider,
      label: body.label,
      config_dir: configDir,
      command: body.command ?? null,
      state: 'connected',
      max_sessions_per_5h: body.max_sessions_per_5h ?? deps.config.accounts.default_max_sessions_per_5h,
      limit_until: null,
      five_hour_utilization: null,
      five_hour_resets_at: null,
      seven_day_utilization: null,
      seven_day_resets_at: null,
      rate_status: null,
      rate_updated_at: null,
      created_at: now,
    };
    deps.db.tx((t) => {
      t.insertAccount(account);
      t.insertEvent({
        run_id: null,
        task_id: null,
        session_id: null,
        ts: now,
        kind: 'account.changed',
        payload: { account_id: id, change: 'created' },
      });
    });
    return reply.status(201).header('Location', `/v1/accounts/${id}`).send(toApiAccount(account));
  });
}
