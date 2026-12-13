import { describe, expect, it } from 'vitest';
import { fetchForKey } from '../../src/state/fetch-for-key';
import { createApi } from '../../src/api/create-api';
import { createRequester } from '../../src/api/request';
import { makeFakeFetch, problem } from '../helpers/fake-fetch';
import type { FixtureName } from '../helpers/fixtures';
import { fixtureBody } from '../helpers/fixtures';

function setup(fixture: FixtureName = 'running', extra: Parameters<typeof makeFakeFetch>[1] = {}) {
  const fake = makeFakeFetch(fixture, extra);
  return { fake, api: createApi(createRequester(fake.fetch)) };
}

describe('fetchForKey', () => {
  it('run -> runs patch', async () => {
    const { api, fake } = setup();
    const patch = await fetchForKey(api, { kind: 'run', id: 'r-4kx9m2' });
    expect(Object.keys(patch.runs ?? {})).toEqual(['r-4kx9m2']);
    expect(fake.calls[0]?.url).toBe('/v1/runs/r-4kx9m2');
  });
  it('task -> tasks patch', async () => {
    const task = fixtureBody('running', 'listTasks').items[1];
    const { api } = setup('running', { 'GET /v1/tasks/r-4kx9m2.t2': { status: 200, body: task } });
    const patch = await fetchForKey(api, { kind: 'task', id: 'r-4kx9m2.t2' });
    expect(patch.tasks?.['r-4kx9m2.t2']?.n).toBe(2);
  });
  it('session -> sessions patch without the log tail, asking for 200 lines', async () => {
    const { api, fake } = setup();
    const patch = await fetchForKey(api, { kind: 'session', id: 's_k3m9q2xa' });
    expect(fake.calls[0]?.url).toBe('/v1/sessions/s_k3m9q2xa?tail_lines=200');
    expect(patch.sessions?.['s_k3m9q2xa']?.role).toBe('builder');
    expect('log_tail' in (patch.sessions?.['s_k3m9q2xa'] ?? {})).toBe(false);
  });
  it('plan -> plans patch', async () => {
    const { api } = setup('plan-review');
    const patch = await fetchForKey(api, { kind: 'plan', id: 'r-4kx9m2' });
    expect(patch.plans?.['r-4kx9m2']?.plan.version).toBe(2);
  });
  it('checks and findings -> arrays keyed by task id (limit 200)', async () => {
    const { api, fake } = setup();
    const c = await fetchForKey(api, { kind: 'checks', id: 'r-4kx9m2.t1' });
    const f = await fetchForKey(api, { kind: 'findings', id: 'r-4kx9m2.t1' });
    expect(c.checks?.['r-4kx9m2.t1']).toHaveLength(2);
    expect(f.findings?.['r-4kx9m2.t1']).toEqual([]);
    expect(fake.calls.map((x) => x.url)).toEqual(['/v1/tasks/r-4kx9m2.t1/checks?limit=200', '/v1/tasks/r-4kx9m2.t1/findings?limit=200']);
  });
  it('accounts and profiles -> records keyed by id', async () => {
    const { api, fake } = setup();
    const a = await fetchForKey(api, { kind: 'accounts' });
    const p = await fetchForKey(api, { kind: 'profiles', id: 'a_4kx9m2' });
    expect(Object.keys(a.accounts ?? {})).toEqual(['a_4kx9m2']);
    expect(Object.keys(p.profiles ?? {})).toEqual(['pf_7bq2zc', 'pf_9c3dxe']);
    expect(fake.calls.map((x) => x.url)).toEqual(['/v1/accounts?limit=200', '/v1/accounts/a_4kx9m2/profiles?limit=200']);
  });
  it('propagates ApiError', async () => {
    const { api } = setup('running', { 'GET /v1/runs/r-4kx9m2': problem(404, 'not_found', 'gone') });
    await expect(fetchForKey(api, { kind: 'run', id: 'r-4kx9m2' })).rejects.toMatchObject({ code: 'not_found' });
  });
});
