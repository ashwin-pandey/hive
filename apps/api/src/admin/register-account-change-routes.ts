import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ACCOUNT_ID_PATTERN, AccountState } from '@orch/core/enums';
import type { Account, AccountId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
// The bare-builtin pattern `util/*` in eslint.config.js also matches these relative paths.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseIdParam } from '../util/parse-id-param';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
import { toApiAccount } from '../views/admin-views';
import { checkCommand, commandSchema } from './command-schema';

const patchAccountSchema = z.strictObject({
  label: z.string().min(1).max(64).optional(),
  state: z.enum(AccountState).optional(),
  max_sessions_per_5h: z.number().int().min(1).nullable().optional(),
  command: commandSchema.nullable().optional(),
}).refine((b) => Object.keys(b).length > 0, { message: 'Send at least one property.' });

function loadAccount(deps: Pick<ApiDeps, 'db'>, raw: unknown): Account {
  const id = parseIdParam(raw, ACCOUNT_ID_PATTERN, 'accountId') as AccountId;
  const account = deps.db.read.getAccount(id);
  if (account === null) throw new ApiError('not_found', `Account ${id} does not exist.`);
  return account;
}

export function registerAccountChangeRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock' | 'resolveCommand'>): void {
  app.patch('/v1/accounts/:accountId', async (request) => {
    const body = parseWith(patchAccountSchema, request.body);
    const account = loadAccount(deps, (request.params as Record<string, unknown>).accountId);
    if (body.label !== undefined && deps.db.read.listAccounts().some((a) => a.id !== account.id && a.label === body.label)) {
      throw new ApiError('conflict_state', `An account labelled "${body.label}" already exists.`);
    }
    if (body.command !== undefined) await checkCommand(deps, account.provider, body.command);
    const patch: Partial<Account> = {};
    if (body.label !== undefined) patch.label = body.label;
    if (body.state !== undefined) patch.state = body.state;
    if (body.max_sessions_per_5h !== undefined) patch.max_sessions_per_5h = body.max_sessions_per_5h;
    if (body.command !== undefined) patch.command = body.command;
    deps.db.tx((t) => {
      t.updateAccount(account.id, patch);
      t.insertEvent({ run_id: null, task_id: null, session_id: null, ts: deps.clock.now(), kind: 'account.changed', payload: { account_id: account.id, change: 'updated' } });
    });
    return toApiAccount(loadAccount(deps, account.id));
  });
  app.delete('/v1/accounts/:accountId', async (request, reply) => {
    const account = loadAccount(deps, (request.params as Record<string, unknown>).accountId);
    if (deps.db.read.listProfiles().some((p) => p.account_id === account.id)) {
      throw new ApiError('conflict_state', 'Remove the profiles of this account first.');
    }
    deps.db.tx((t) => {
      t.deleteAccount(account.id);
      t.insertEvent({ run_id: null, task_id: null, session_id: null, ts: deps.clock.now(), kind: 'account.changed', payload: { account_id: account.id, change: 'deleted' } });
    });
    return reply.status(204).send();
  });
}
