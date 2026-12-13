// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { PlanReviewScreen } from '../../src/screens/plan-review-screen';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

afterEach(() => cleanup());
const detail = fixtureBody('plan-review', 'getPlan');
const run = fixtureBody('plan-review', 'getRun');
const ETAG = detail.etag as string;
const pretty = JSON.stringify(detail.plan.body, null, 2);
const edited = JSON.stringify({ tasks: [{ ...detail.plan.body.tasks[0], title: 'Renamed' }, detail.plan.body.tasks[1]] }, null, 2);
const open = (extra: Record<string, unknown> = {}) => renderScreen(<PlanReviewScreen runId="r-4kx9m2" />, { fixture: 'plan-review', path: '/runs/r-4kx9m2/plan', extra: extra as never });
const ready = () => waitFor(() => expect(screen.getByTestId('plan-editor')).toBeTruthy());
const typeIn = (text: string) => fireEvent.change(screen.getByTestId('plan-editor'), { target: { value: text } });

describe('PlanReviewScreen: loading and display', () => {
  it('shows loading, then header, task list, editor, revise box and actions', async () => {
    open();
    expect(screen.getByTestId('screen-plan')).toBeTruthy();
    expect(screen.getByTestId('plan-loading')).toBeTruthy();
    await ready();
    expect(screen.queryByTestId('plan-loading')).toBeNull();
    expect(screen.getByTestId('plan-goal').textContent).toBe('Add pagination to the tickets endpoint');
    expect(screen.getByTestId('plan-task-1').textContent).toContain('t1 Task 1');
    expect((screen.getByTestId('plan-editor') as HTMLTextAreaElement).value).toBe(pretty);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId('plan-save') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('plan-revise-input')).toBeTruthy();
    expect(screen.queryByTestId('plan-readonly')).toBeNull();
    expect(screen.queryByTestId('plan-planning')).toBeNull();
    expect((screen.getByTestId('plan-version-select') as HTMLSelectElement).value).toBe('2');
  });
  it('shows an error block whose retry reloads', async () => {
    let n = 0;
    open({ 'GET /v1/runs/r-4kx9m2/plan': () => (++n === 1 ? problem(500, 'internal', 'Plan store down') : { status: 200, body: detail }) });
    await waitFor(() => expect(screen.getByTestId('plan-error').textContent).toContain('Plan store down'));
    await userEvent.click(screen.getByTestId('plan-error-retry'));
    await ready();
  });
  it('shows plan-not-found when the run does not exist', async () => {
    open({ 'GET /v1/runs/r-4kx9m2': problem(404, 'not_found', 'Run not found') });
    await waitFor(() => expect(screen.getByTestId('plan-not-found')).toBeTruthy());
  });
  it('a planning run with no plan yet shows only the planning note', async () => {
    open({ 'GET /v1/runs/r-4kx9m2': { status: 200, body: { ...run, state: 'planning' } }, 'GET /v1/runs/r-4kx9m2/plan': problem(404, 'not_found', 'No plan') });
    await waitFor(() => expect(screen.getByTestId('plan-planning').textContent).toContain('The planner is working'));
    expect(screen.queryByTestId('plan-editor')).toBeNull();
  });
});

describe('PlanReviewScreen: editing and saving', () => {
  it('editing makes the plan dirty: save on, approve off, hint shown, revise off', async () => {
    open();
    await ready();
    typeIn(edited);
    expect((screen.getByTestId('plan-save') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('plan-dirty-hint')).toBeTruthy();
    expect((screen.getByTestId('plan-revise-submit') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('plan-revise-input') as HTMLTextAreaElement).disabled).toBe(true);
  });
  it('invalid JSON shows the parse error and keeps save off', async () => {
    open();
    await ready();
    typeIn('{"tasks": [');
    expect(screen.getByTestId('plan-parse-error')).toBeTruthy();
    expect((screen.getByTestId('plan-save') as HTMLButtonElement).disabled).toBe(true);
  });
  it('save sends If-Match with the loaded etag and the parsed body, then clears the edit', async () => {
    const saved = { ...detail, etag: '"new-etag"', plan: { ...detail.plan, body: JSON.parse(edited) } };
    const view = open({ 'PUT /v1/runs/r-4kx9m2/plan': { status: 200, body: saved } });
    await ready();
    typeIn(edited);
    await userEvent.click(screen.getByTestId('plan-save'));
    await waitFor(() => expect(screen.queryByTestId('plan-dirty-hint')).toBeNull());
    const put = view.fake.calls.find((c) => c.method === 'PUT')!;
    expect(put.headers['If-Match']).toBe(ETAG);
    expect(put.body).toEqual({ body: JSON.parse(edited) });
    expect((screen.getByTestId('plan-editor') as HTMLTextAreaElement).value).toBe(edited);
    expect(screen.getByTestId('plan-task-1').textContent).toContain('Renamed');
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(false);
  });
  it('a 412 shows the conflict note and reload refetches the plan', async () => {
    const view = open({ 'PUT /v1/runs/r-4kx9m2/plan': problem(412, 'precondition_failed', 'stale', { current_etag: '"x"' }) });
    await ready();
    typeIn(edited);
    await userEvent.click(screen.getByTestId('plan-save'));
    await waitFor(() => expect(screen.getByTestId('plan-conflict')).toBeTruthy());
    const before = view.fake.calls.filter((c) => c.url === '/v1/runs/r-4kx9m2/plan' && c.method === 'GET').length;
    await userEvent.click(screen.getByTestId('plan-conflict-reload'));
    await waitFor(() => expect(view.fake.calls.filter((c) => c.url === '/v1/runs/r-4kx9m2/plan' && c.method === 'GET').length).toBe(before + 1));
  });
  it('a 422 plan_invalid lists the server field errors in the editor', async () => {
    open({ 'PUT /v1/runs/r-4kx9m2/plan': problem(422, 'plan_invalid', 'Plan is invalid', { fields: [{ field: 'tasks.0.title', message: 'too short' }] }) });
    await ready();
    typeIn(edited);
    await userEvent.click(screen.getByTestId('plan-save'));
    await waitFor(() => expect(screen.getByTestId('plan-errors').textContent).toContain('tasks.0.title: too short'));
  });
});

describe('PlanReviewScreen: approve and revise', () => {
  it('approve sends If-Match and navigates to the run', async () => {
    const view = open({ 'POST /v1/runs/r-4kx9m2/plan/approve': { status: 200, body: { ...run, state: 'running' } } });
    await ready();
    await userEvent.click(screen.getByTestId('plan-approve'));
    await waitFor(() => expect(window.location.pathname).toBe('/runs/r-4kx9m2'));
    const post = view.fake.calls.find((c) => c.url === '/v1/runs/r-4kx9m2/plan/approve')!;
    expect(post.headers['If-Match']).toBe(ETAG);
    expect(post.body).toBeUndefined();
  });
  it('a 409 run_not_approvable shows the problem detail', async () => {
    open({ 'POST /v1/runs/r-4kx9m2/plan/approve': problem(409, 'run_not_approvable', 'Run is not awaiting approval') });
    await ready();
    await userEvent.click(screen.getByTestId('plan-approve'));
    await waitFor(() => expect(screen.getByTestId('plan-approve-error').textContent).toContain('Run is not awaiting approval'));
    expect(window.location.pathname).toBe('/runs/r-4kx9m2/plan');
  });
  it('a 422 profile_missing_role shows detail and fields', async () => {
    open({ 'POST /v1/runs/r-4kx9m2/plan/approve': problem(422, 'profile_missing_role', 'No profile has the qa role', { fields: [{ field: 'profiles', message: 'qa missing' }] }) });
    await ready();
    await userEvent.click(screen.getByTestId('plan-approve'));
    await waitFor(() => expect(screen.getByTestId('plan-approve-error').textContent).toContain('profiles: qa missing'));
  });
  it('a 412 on approve shows the conflict note', async () => {
    open({ 'POST /v1/runs/r-4kx9m2/plan/approve': problem(412, 'precondition_failed', 'stale') });
    await ready();
    await userEvent.click(screen.getByTestId('plan-approve'));
    await waitFor(() => expect(screen.getByTestId('plan-conflict')).toBeTruthy());
  });
  it('revise posts the instruction and then shows the planning note', async () => {
    const view = open({ 'POST /v1/runs/r-4kx9m2/plan/revise': { status: 202, body: { ...run, state: 'planning' } } });
    await ready();
    await userEvent.type(screen.getByTestId('plan-revise-input'), 'Split task 2');
    await userEvent.click(screen.getByTestId('plan-revise-submit'));
    await waitFor(() => expect(screen.getByTestId('plan-planning')).toBeTruthy());
    expect(view.fake.calls.find((c) => c.url === '/v1/runs/r-4kx9m2/plan/revise')?.body).toEqual({ instruction: 'Split task 2' });
  });
});

describe('PlanReviewScreen: read-only cases', () => {
  it('choosing an older version loads it read-only', async () => {
    const v1 = { ...detail, plan: { ...detail.plan, id: 'r-4kx9m2.v1', version: 1 } };
    const view = open({ 'GET /v1/runs/r-4kx9m2/plan?version=1': { status: 200, body: v1 } });
    await ready();
    await userEvent.selectOptions(screen.getByTestId('plan-version-select'), '1');
    await waitFor(() => expect(screen.getByTestId('plan-readonly')).toBeTruthy());
    expect(view.fake.calls.some((c) => c.url === '/v1/runs/r-4kx9m2/plan?version=1')).toBe(true);
    expect((screen.getByTestId('plan-editor') as HTMLTextAreaElement).readOnly).toBe(true);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.selectOptions(screen.getByTestId('plan-version-select'), '2');
    await waitFor(() => expect(screen.queryByTestId('plan-readonly')).toBeNull());
  });
  it('a run that is already running shows the plan read-only with a link to the run', async () => {
    open({ 'GET /v1/runs/r-4kx9m2': { status: 200, body: { ...run, state: 'running' } } });
    await ready();
    expect(screen.getByTestId('plan-readonly')).toBeTruthy();
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('plan-run-link').getAttribute('href')).toBe('/runs/r-4kx9m2');
  });
});
