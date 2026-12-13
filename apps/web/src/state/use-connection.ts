import { useEffect, useRef } from 'react';
import type { RunState } from '../api/types';
import { useApi } from '../api/use-api';
import { connect } from './connect';
import { reduce } from './reducer';
import { useStore } from './use-store';
import type { Action } from './types';

export function useConnection(stateFilter: RunState | null): void {
  const api = useApi();
  const { state, dispatch } = useStore();
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    // connect() reads getState right after dispatching its snapshot, before React
    // re-renders, so keep the ref in step with each dispatch as well as on every render.
    const dispatchTracked = (action: Action): void => {
      stateRef.current = reduce(stateRef.current, action);
      dispatch(action);
    };
    const connection = connect({
      api,
      dispatch: dispatchTracked,
      getState: () => stateRef.current,
      createEventSource: (url) => new EventSource(url),
      ...(stateFilter ? { stateFilter } : {}),
    });
    return () => {
      connection.close();
    };
  }, [api, dispatch, stateFilter]);
}
