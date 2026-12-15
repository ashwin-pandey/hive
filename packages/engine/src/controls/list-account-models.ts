import type { AccountId } from '@orch/core/types';
import type { ListModelsResult } from '@orch/core/ports';
import type { EngineCtx } from '../engine-state';
import { resolveCommandCached } from '../resolve-command-cached';

type Result = ListModelsResult | { ok: false; code: 'unknown_account' | 'unsupported'; message: string };

const TTL_MS = 5 * 60 * 1000;
const caches = new WeakMap<object, Map<string, { at: number; result: ListModelsResult }>>();

/** The models an account's CLI offers. Remembered for five minutes per account; failures are not remembered. */
export async function listAccountModels(ctx: EngineCtx, accountId: AccountId): Promise<Result> {
  const { deps } = ctx;
  const account = deps.db.read.getAccount(accountId);
  if (account === null) return { ok: false, code: 'unknown_account', message: 'No such account.' };
  const adapter = deps.adapters[account.provider];
  if (adapter?.listModels === undefined) return { ok: false, code: 'unsupported', message: 'This provider cannot list its models.' };

  let cache = caches.get(ctx.state);
  if (cache === undefined) {
    cache = new Map();
    caches.set(ctx.state, cache);
  }
  const now = deps.clock.mono();
  const key = account.id + '|' + (account.command ?? '');
  const hit = cache.get(key);
  if (hit !== undefined && now - hit.at < TTL_MS) return hit.result;

  let req: Parameters<NonNullable<typeof adapter.listModels>>[0] = { accountConfigDir: account.config_dir };
  if (account.command !== null && account.provider !== 'fake') {
    const resolved = await resolveCommandCached(ctx, account.command);
    if (!resolved.ok) return { ok: false, code: 'error', message: resolved.error };
    req = { ...req, command: resolved.value.bin, commandArgs: resolved.value.args, commandEnv: resolved.value.env };
  }
  const result = await adapter.listModels(req);
  if (result.ok) cache.set(key, { at: now, result });
  return result;
}
