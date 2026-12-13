import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import type { Dispatch, ReactElement, ReactNode } from 'react';
import { useApi } from '../api/use-api';
import { createEffectRunner } from './create-effect-runner';
import type { EffectRunner } from './create-effect-runner';
import { fetchForKey } from './fetch-for-key';
import { initialState } from './initial-state';
import { reduce } from './reducer';
import type { Action, AppState } from './types';

export interface StoreValue {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider(props: {
  children?: ReactNode;
  initialState?: AppState;
  debounceMs?: number;
}): ReactElement {
  const api = useApi();
  const [state, dispatch] = useReducer(reduce, undefined, () => props.initialState ?? initialState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const runnerRef = useRef<EffectRunner | null>(null);
  const debounceMs = props.debounceMs;

  useEffect(() => {
    // The runner reads state right after it dispatches (drain runs before React re-renders),
    // so keep the ref in step with each dispatch as well as on every render.
    const dispatchTracked: Dispatch<Action> = (action) => {
      stateRef.current = reduce(stateRef.current, action);
      dispatch(action);
    };
    const runner = createEffectRunner({
      getState: () => stateRef.current,
      dispatch: dispatchTracked,
      fetchKey: (key) => fetchForKey(api, key),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      ...(debounceMs === undefined ? {} : { debounceMs }),
    });
    runnerRef.current = runner;
    runner.notify();
    return () => {
      runner.dispose();
    };
  }, [api, debounceMs]);

  useEffect(() => {
    runnerRef.current?.notify();
  }, [state.pending]);

  const value = useMemo<StoreValue>(() => ({ state, dispatch }), [state]);

  return <StoreContext.Provider value={value}>{props.children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (value === null) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
