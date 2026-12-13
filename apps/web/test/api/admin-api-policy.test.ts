import { describe, expect, it } from 'vitest';
import { createAdminApi } from '../../src/api/admin-api';
import { createRequester } from '../../src/api/request';
import { makeFakeFetch } from '../helpers/fake-fetch';

describe('putRepoPolicy', () => {
  it('PUTs the policy to /repo-policies/<owner>/<repo>', async () => {
    const reply = { repo: 'solarsquare/itt-api', require_ticket: false, test_argv: ['pnpm', 'test'], updated_at: '2026-12-13T09:00:00.000Z' };
    const fake = makeFakeFetch('running', { 'PUT /v1/repo-policies/solarsquare/itt-api': { status: 200, body: reply } });
    const api = createAdminApi(createRequester(fake.fetch));
    const out = await api.putRepoPolicy('solarsquare', 'itt-api', { require_ticket: false, test_argv: ['pnpm', 'test'] });
    expect(out.test_argv).toEqual(['pnpm', 'test']);
    expect(fake.calls[0]?.method).toBe('PUT');
    expect(fake.calls[0]?.body).toEqual({ require_ticket: false, test_argv: ['pnpm', 'test'] });
  });
  it('sends null test_argv as null', async () => {
    const fake = makeFakeFetch('running', { 'PUT /v1/repo-policies/o/r': { status: 200, body: { repo: 'o/r', require_ticket: true, test_argv: null, updated_at: null } } });
    const api = createAdminApi(createRequester(fake.fetch));
    await api.putRepoPolicy('o', 'r', { require_ticket: true, test_argv: null });
    expect(fake.calls[0]?.body).toEqual({ require_ticket: true, test_argv: null });
  });
});
