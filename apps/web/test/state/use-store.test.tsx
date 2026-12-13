// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderScreen } from '../helpers/render';
import { useStore } from '../../src/state/use-store';
import { stateFromFixture } from '../helpers/state-from-fixture';
import { initialState } from '../../src/state/initial-state';
import { render } from '@testing-library/react';

afterEach(() => cleanup());

function Probe() {
  const { state, dispatch } = useStore();
  return (
    <div>
      <span data-testid="conn">{state.conn}</span>
      <span data-testid="goal">{state.runs['r-4kx9m2']?.goal ?? 'none'}</span>
      <button data-testid="go-live" onClick={() => dispatch({ type: 'conn', conn: 'live' })}>live</button>
    </div>
  );
}

describe('StoreProvider and useStore', () => {
  it('starts from the initial state', () => {
    renderScreen(<Probe />, { fixture: 'empty' });
    expect(screen.getByTestId('conn').textContent).toBe('idle');
    expect(screen.getByTestId('goal').textContent).toBe('none');
  });
  it('uses the initialState prop when given', () => {
    renderScreen(<Probe />, { fixture: 'running', initialState: stateFromFixture('running') });
    expect(screen.getByTestId('conn').textContent).toBe('live');
    expect(screen.getByTestId('goal').textContent).toBe('Add pagination to the tickets endpoint');
  });
  it('dispatch updates the state', () => {
    renderScreen(<Probe />, { fixture: 'empty' });
    act(() => screen.getByTestId('go-live').click());
    expect(screen.getByTestId('conn').textContent).toBe('live');
  });
  it('drains state.pending with the api and applies the snapshot', async () => {
    const init = { ...initialState(), pending: [{ kind: 'run' as const, id: 'r-4kx9m2' }] };
    renderScreen(<Probe />, { fixture: 'running', initialState: init });
    await waitFor(() => expect(screen.getByTestId('goal').textContent).toBe('Add pagination to the tickets endpoint'));
  });
  it('useStore throws outside a provider', () => {
    const spy = console.error;
    console.error = () => undefined;
    expect(() => render(<Probe />)).toThrow('useStore must be used inside StoreProvider');
    console.error = spy;
  });
});
