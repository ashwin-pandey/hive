import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createApi } from '../../src/api/create-api';
import { createRequester } from '../../src/api/request';
import { ApiProvider } from '../../src/api/use-api';
import { StoreProvider } from '../../src/state/use-store';
import type { AppState } from '../../src/state/types';
import { makeFakeFetch } from './fake-fetch';
import type { FakeFetch, FakeReply, RecordedCall } from './fake-fetch';
import type { FixtureName } from './fixtures';

export interface RenderScreenOptions {
  fixture: FixtureName;
  path?: string;
  extra?: Record<string, FakeReply | ((call: RecordedCall) => FakeReply)>;
  initialState?: AppState;
}

/** Renders `ui` inside ApiProvider (fake fetch over a fixture) and StoreProvider. Sets the browser URL first. */
export function renderScreen(ui: ReactElement, opts: RenderScreenOptions): ReturnType<typeof render> & { fake: FakeFetch } {
  window.history.replaceState({}, '', opts.path ?? '/runs');
  const fake = makeFakeFetch(opts.fixture, opts.extra ?? {});
  const api = createApi(createRequester(fake.fetch));
  const wrapped = (
    <ApiProvider api={api}>
      <StoreProvider {...(opts.initialState ? { initialState: opts.initialState } : {})}>{ui}</StoreProvider>
    </ApiProvider>
  );
  return { ...render(wrapped), fake };
}
