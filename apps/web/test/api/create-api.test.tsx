// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '../../src/api/create-api';
import { createRequester } from '../../src/api/request';
import { ApiProvider, useApi } from '../../src/api/use-api';
import { makeFakeFetch } from '../helpers/fake-fetch';

afterEach(() => cleanup());

describe('createApi', () => {
  it('merges every operation into one object', () => {
    const api = createApi(createRequester(makeFakeFetch('empty').fetch));
    for (const name of [
      'createRun', 'listRuns', 'getRun', 'pauseRun', 'resumeRun', 'cancelRun', 'getPlan', 'putPlan', 'revisePlan', 'approvePlan',
      'listTasks', 'getTask', 'retryTask', 'skipTask', 'listTaskChecks', 'listTaskFindings', 'listSessions', 'getSession', 'listMemoryNotes',
      'listEvents', 'getGithubStatus', 'listAccounts', 'createAccount', 'patchAccount', 'deleteAccount', 'listProfiles', 'createProfile',
      'patchProfile', 'deleteProfile', 'getSettings', 'putSettings', 'getRepoPolicy', 'putRepoPolicy',
    ]) {
      expect(typeof (api as unknown as Record<string, unknown>)[name]).toBe('function');
    }
  });
});

function Probe() {
  const api = useApi();
  return <div data-testid="p">{typeof api.getRun}</div>;
}

describe('ApiProvider and useApi', () => {
  it('provides the api to descendants', () => {
    const api = createApi(createRequester(makeFakeFetch('empty').fetch));
    render(<ApiProvider api={api}><Probe /></ApiProvider>);
    expect(screen.getByTestId('p').textContent).toBe('function');
  });
  it('throws a clear error outside a provider', () => {
    const spy = console.error;
    console.error = () => undefined;
    expect(() => render(<Probe />)).toThrow('useApi must be used inside ApiProvider');
    console.error = spy;
  });
});
