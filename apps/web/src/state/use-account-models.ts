import { useEffect, useState } from 'react';
import type { ModelInfo } from '../api/types';
import { useApi } from '../api/use-api';

export interface AccountModelsState {
  /** The models the account's CLI offers; null until known, or when it could not say. */
  models: ModelInfo[] | null;
  /** Why the list is not available, when it is not. */
  message: string | null;
  loading: boolean;
}

/** Asks the service which models an account can use. A failure leaves `models` null so the caller falls back to its own suggestions. */
export function useAccountModels(accountId: string): AccountModelsState {
  const api = useApi();
  const [state, setState] = useState<AccountModelsState>({ models: null, message: null, loading: true });
  useEffect(() => {
    let alive = true;
    api.getAccountModels(accountId).then(
      (r) => { if (alive) setState({ models: r.models.length > 0 ? r.models : null, message: r.message, loading: false }); },
      () => { if (alive) setState({ models: null, message: null, loading: false }); },
    );
    return () => { alive = false; };
  }, [api, accountId]);
  return state;
}

/** The list for a dropdown: the discovered models, plus the current value when it is not among them. */
export function withCurrent(models: ModelInfo[], current: string | null): ModelInfo[] {
  return current !== null && current !== '' && !models.some((m) => m.id === current) ? [...models, { id: current, label: current + ' (not offered now)' }] : models;
}
