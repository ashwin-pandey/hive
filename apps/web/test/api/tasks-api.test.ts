import { describe, expect, it } from 'vitest';
import { createTasksApi } from '../../src/api/tasks-api';
import { createRequester } from '../../src/api/request';
import { makeFakeFetch } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

function setup(fixture: 'running' | 'needs-you' = 'running', extra: Parameters<typeof makeFakeFetch>[1] = {}) {
  const fake = makeFakeFetch(fixture, extra);
  return { fake, api: createTasksApi(createRequester(fake.fetch)) };
}

describe('createTasksApi reads', () => {
  it('listTasks asks for limit only when no offset is given', async () => {
    const { fake, api } = setup();
    const page = await api.listTasks('r-4kx9m2', { limit: 200 });
    expect(page.items).toHaveLength(4);
    expect(fake.calls[0]?.url).toBe('/v1/runs/r-4kx9m2/tasks?limit=200');
  });
  it('listTasks adds offset when given', async () => {
    const { fake, api } = setup();
    await api.listTasks('r-4kx9m2', { limit: 50, offset: 50 }).catch(() => undefined);
    expect(fake.calls[0]?.url).toBe('/v1/runs/r-4kx9m2/tasks?limit=50&offset=50');
  });
  it('listTaskChecks and listTaskFindings', async () => {
    const { fake, api } = setup('needs-you');
    const checks = await api.listTaskChecks('r-4kx9m2.t2', { limit: 200 });
    const findings = await api.listTaskFindings('r-4kx9m2.t2', { limit: 200 });
    expect(checks.items[0]?.status).toBe('fail');
    expect(findings.items[0]?.severity).toBe('medium');
    expect(fake.calls.map((c) => c.url)).toEqual(['/v1/tasks/r-4kx9m2.t2/checks?limit=200', '/v1/tasks/r-4kx9m2.t2/findings?limit=200']);
  });
  it('listSessions adds task_id after limit and offset', async () => {
    const { fake, api } = setup();
    await api.listSessions('r-4kx9m2', { limit: 200 });
    await api.listSessions('r-4kx9m2', { limit: 200, task_id: 'r-4kx9m2.t2' }).catch(() => undefined);
    expect(fake.calls.map((c) => c.url)).toEqual(['/v1/runs/r-4kx9m2/sessions?limit=200', '/v1/runs/r-4kx9m2/sessions?limit=200&task_id=r-4kx9m2.t2']);
  });
  it('getSession passes tail_lines', async () => {
    const { fake, api } = setup();
    const s = await api.getSession('s_k3m9q2xa', 200);
    expect(s.log_tail).toContain('Reading src/tickets.ts');
    expect(fake.calls[0]?.url).toBe('/v1/sessions/s_k3m9q2xa?tail_lines=200');
  });
  it('listMemoryNotes and getTask', async () => {
    const task = fixtureBody('running', 'listTasks').items[1];
    const { fake, api } = setup('running', { 'GET /v1/tasks/r-4kx9m2.t2': { status: 200, body: task } });
    const notes = await api.listMemoryNotes('r-4kx9m2', { limit: 200 });
    expect(notes.items[0]?.seq).toBe(1);
    expect((await api.getTask('r-4kx9m2.t2')).n).toBe(2);
    expect(fake.calls[0]?.url).toBe('/v1/runs/r-4kx9m2/memory?limit=200');
  });
});

describe('createTasksApi actions', () => {
  it('retryTask posts guidance only when given', async () => {
    const task = fixtureBody('running', 'listTasks').items[1];
    const { fake, api } = setup('running', { 'POST /v1/tasks/r-4kx9m2.t2/retry': { status: 200, body: task } });
    await api.retryTask('r-4kx9m2.t2');
    await api.retryTask('r-4kx9m2.t2', { guidance: 'Use the existing helper' });
    expect(fake.calls[0]?.body).toBeUndefined();
    expect(fake.calls[1]?.body).toEqual({ guidance: 'Use the existing helper' });
  });
  it('skipTask posts to /skip', async () => {
    const task = fixtureBody('running', 'listTasks').items[1];
    const { fake, api } = setup('running', { 'POST /v1/tasks/r-4kx9m2.t2/skip': { status: 200, body: task } });
    await api.skipTask('r-4kx9m2.t2');
    expect(fake.calls[0]?.method).toBe('POST');
    expect(fake.calls[0]?.url).toBe('/v1/tasks/r-4kx9m2.t2/skip');
  });
});
