import { describe, expect, it, vi } from 'vitest';
import { listAccountModels } from '../src/controls/list-account-models';

function ctxWith(account: unknown, adapter: unknown) {
  let mono = 0;
  const ctx = {
    state: {},
    deps: { db: { read: { getAccount: () => account } }, adapters: { antigravity: adapter, claude_code: undefined }, clock: { mono: () => mono } },
  } as never;
  return { ctx, advance: (ms: number) => { mono += ms; } };
}
const acct = { id: 'a_1', provider: 'antigravity', config_dir: '/c', command: null };

describe('listAccountModels', () => {
  it('is unknown_account for a missing account and unsupported when the adapter cannot list', async () => {
    expect(await listAccountModels(ctxWith(null, {}).ctx, 'a_x' as never)).toMatchObject({ ok: false, code: 'unknown_account' });
    expect(await listAccountModels(ctxWith(acct, {}).ctx, 'a_1' as never)).toMatchObject({ ok: false, code: 'unsupported' });
  });
  it('asks the adapter with the account folder and remembers a success for five minutes', async () => {
    const listModels = vi.fn(async () => ({ ok: true, source: 'cli', models: [{ id: 'm', label: 'M' }] }));
    const { ctx, advance } = ctxWith(acct, { listModels });
    expect(await listAccountModels(ctx, 'a_1' as never)).toMatchObject({ ok: true, models: [{ id: 'm' }] });
    await listAccountModels(ctx, 'a_1' as never);
    expect(listModels).toHaveBeenCalledTimes(1);
    expect(listModels).toHaveBeenCalledWith({ accountConfigDir: '/c' });
    advance(5 * 60 * 1000 + 1);
    await listAccountModels(ctx, 'a_1' as never);
    expect(listModels).toHaveBeenCalledTimes(2);
  });
  it('does not remember a failure', async () => {
    const listModels = vi.fn(async () => ({ ok: false, code: 'not_logged_in', message: 'sign in' }));
    const { ctx } = ctxWith(acct, { listModels });
    await listAccountModels(ctx, 'a_1' as never);
    await listAccountModels(ctx, 'a_1' as never);
    expect(listModels).toHaveBeenCalledTimes(2);
  });
});
