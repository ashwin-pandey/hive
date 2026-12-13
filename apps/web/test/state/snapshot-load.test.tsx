// @vitest-environment jsdom
import { cleanup, screen, waitFor, act } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { loadSnapshot } from '../../src/state/load-snapshot';
import { useSnapshotLoad } from '../../src/state/use-snapshot-load';
import { useStore } from '../../src/state/use-store';
import { initialState } from '../../src/state/initial-state';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import type { Action, AppState } from '../../src/state/types';

afterEach(() => cleanup());

describe('loadSnapshot', () => {
  it('reads lastEventId before the request starts and dispatches one snapshot', async () => {
    let state: AppState = { ...initialState(), lastEventId: 10 };
    const actions: Action[] = [];
    await loadSnapshot(
      { getState: () => state, dispatch: (a) => actions.push(a) },
      async () => { state = { ...state, lastEventId: 14 }; return { runsTotal: 2 }; },
    );
    expect(actions).toEqual([{ type: 'snapshot', patch: { runsTotal: 2 }, startedAtEventId: 10 }]);
  });
  it('dispatches nothing and rethrows when the load fails', async () => {
    const actions: Action[] = [];
    await expect(loadSnapshot({ getState: initialState, dispatch: (a) => actions.push(a) }, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(actions).toEqual([]);
  });
});

function Probe(props: { fail?: boolean }) {
  const { state } = useStore();
  const load = useSnapshotLoad(async (api) => {
    const run = await api.getRun('r-4kx9m2');
    return { runs: { [run.id]: run } };
  }, ['r-4kx9m2']);
  return (
    <div>
      <span data-testid="status">{load.status}</span>
      <span data-testid="goal">{state.runs['r-4kx9m2']?.goal ?? 'none'}</span>
      <button data-testid="reload" onClick={load.reload}>reload</button>
      {props.fail ? null : null}
    </div>
  );
}

describe('useSnapshotLoad', () => {
  it('goes from loading to ready and stores the patch', async () => {
    renderScreen(<Probe />, { fixture: 'running' });
    expect(screen.getByTestId('status').textContent).toBe('loading');
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('ready'));
    expect(screen.getByTestId('goal').textContent).toBe('Add pagination to the tickets endpoint');
  });
  it('reports error when the request fails, and reload retries', async () => {
    let calls = 0;
    renderScreen(<Probe />, { fixture: 'running', extra: { 'GET /v1/runs/r-4kx9m2': () => { calls += 1; return calls === 1 ? problem(500, 'internal', 'x') : { status: 200, body: { id: 'r-4kx9m2', goal: 'again', state: 'running', task_counts: {}, } } }; } });
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('error'));
    act(() => screen.getByTestId('reload').click());
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('ready'));
    expect(screen.getByTestId('goal').textContent).toBe('again');
  });
});
