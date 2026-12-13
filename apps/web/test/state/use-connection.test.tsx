// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderScreen } from '../helpers/render';
import { useConnection } from '../../src/state/use-connection';
import { useStore } from '../../src/state/use-store';
import { FakeEventSource } from '../helpers/fake-event-source';

beforeEach(() => {
  FakeEventSource.reset();
  (globalThis as unknown as { EventSource: unknown }).EventSource = FakeEventSource;
});
afterEach(() => cleanup());

function Probe() {
  useConnection(null);
  const { state } = useStore();
  return <div><span data-testid="conn">{state.conn}</span><span data-testid="runs">{state.runOrder.join(',')}</span></div>;
}

describe('useConnection', () => {
  it('boots on mount, fills the store and opens the stream from the newest id', async () => {
    renderScreen(<Probe />, { fixture: 'running' });
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    expect(FakeEventSource.instances[0]?.url).toBe('/v1/events/stream?after=40');
    expect(screen.getByTestId('runs').textContent).toBe('r-4kx9m2');
    act(() => FakeEventSource.instances[0]?.emitOpen());
    expect(screen.getByTestId('conn').textContent).toBe('live');
  });
  it('closes the stream on unmount', async () => {
    const view = renderScreen(<Probe />, { fixture: 'running' });
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    view.unmount();
    expect(FakeEventSource.instances[0]?.closed).toBe(true);
  });
  it('shows offline when the boot fails', async () => {
    renderScreen(<Probe />, { fixture: 'empty', extra: { 'GET /v1/events?limit=1': { status: 500, body: { code: 'internal', detail: 'x', status: 500, type: 't', title: 't', retryable: false, request_id: 'r' } } } });
    await waitFor(() => expect(screen.getByTestId('conn').textContent).toBe('offline'));
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});
