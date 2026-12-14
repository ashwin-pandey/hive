import { describe, it, expect } from 'vitest';
import { registerPromptRoutes } from '../../src/admin/register-prompt-routes';
import type { PlannerPromptStore, PlannerPromptView } from '../../src/api-deps';
import { makeDeps } from '../helpers/make-deps';
import { makeRouteApp } from '../helpers/route-app';

class Bad extends Error { override name = 'PlannerPromptError'; }
function fakeStore(): PlannerPromptStore {
  let text = 'default';
  const view = (): PlannerPromptView => ({ text, default_text: 'default', is_default: text === 'default', placeholders: ['goal'] });
  return {
    get: view,
    async set(t) { if (t.includes('bad')) throw new Bad('Missing placeholders: {{goal}}.'); text = t; return view(); },
    async reset() { text = 'default'; return view(); },
  };
}
const setup = async (store?: PlannerPromptStore) => makeRouteApp(makeDeps(store ? { plannerPrompt: store } : {}), registerPromptRoutes);

describe('planner prompt routes', () => {
  it('GET returns the prompt, PUT saves, DELETE resets', async () => {
    const app = await setup(fakeStore());
    expect((await app.inject({ url: '/v1/prompts/planner' })).json()).toMatchObject({ text: 'default', is_default: true });
    const put = await app.inject({ method: 'PUT', url: '/v1/prompts/planner', payload: { text: 'mine' } });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({ text: 'mine', is_default: false });
    expect((await app.inject({ method: 'DELETE', url: '/v1/prompts/planner' })).json()).toMatchObject({ text: 'default', is_default: true });
  });
  it('PUT with an invalid prompt is 422 with the reason; a malformed body is 422 too', async () => {
    const app = await setup(fakeStore());
    const bad = await app.inject({ method: 'PUT', url: '/v1/prompts/planner', payload: { text: 'bad' } });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().fields[0]).toEqual({ field: 'text', message: 'Missing placeholders: {{goal}}.' });
    expect((await app.inject({ method: 'PUT', url: '/v1/prompts/planner', payload: { nope: 1 } })).statusCode).toBe(422);
  });
  it('404 when the service has no prompt store', async () => {
    const app = await setup();
    expect((await app.inject({ url: '/v1/prompts/planner' })).statusCode).toBe(404);
  });
});
