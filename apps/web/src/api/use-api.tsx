import { createContext, useContext } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { Api } from './create-api';

const ApiContext = createContext<Api | null>(null);

export function ApiProvider(props: { api: Api; children?: ReactNode }): ReactElement {
  return <ApiContext.Provider value={props.api}>{props.children}</ApiContext.Provider>;
}

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (api === null) throw new Error('useApi must be used inside ApiProvider');
  return api;
}
