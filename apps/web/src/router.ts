import { useEffect, useMemo, useSyncExternalStore } from 'react';

export type Route =
  | { name: 'redirect' }
  | { name: 'runs'; state: string | null }
  | { name: 'run'; runId: string; taskId: string | null; phase: string; tab: RunTab | null }
  | { name: 'plan'; runId: string }
  | { name: 'accounts' }
  | { name: 'settings' }
  | { name: 'not_found' };

export type RunTab = 'timeline' | 'plan' | 'branches' | 'memory';
export const RUN_TABS: readonly RunTab[] = ['timeline', 'plan', 'branches', 'memory'];

const RUN_STATES: ReadonlySet<string> = new Set([
  'planning',
  'awaiting_approval',
  'running',
  'paused',
  'finishing',
  'done',
  'failed',
  'cancelled',
]);

const RUN_ID_RE = /^r-[0-9a-hjkmnp-tv-z]{6}$/;
const TASK_ID_RE = /^r-[0-9a-hjkmnp-tv-z]{6}\.t[1-9][0-9]*$/;

export function matchRoute(url: string): Route {
  const cut = url.indexOf('?');
  let pathname = cut === -1 ? url : url.slice(0, cut);
  const search = cut === -1 ? '' : url.slice(cut + 1);
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  const params = new URLSearchParams(search);

  if (pathname === '/') {
    return { name: 'redirect' };
  }
  if (pathname === '/runs') {
    const state = params.get('state');
    return { name: 'runs', state: state !== null && RUN_STATES.has(state) ? state : null };
  }
  if (pathname === '/settings/accounts') {
    return { name: 'accounts' };
  }
  if (pathname === '/settings') {
    return { name: 'settings' };
  }

  const segments = pathname.split('/');
  // segments[0] is '' because pathname starts with '/'
  if (segments.length === 3 && segments[1] === 'runs' && RUN_ID_RE.test(segments[2] ?? '')) {
    const runId = segments[2] ?? '';
    const task = params.get('task');
    const phase = params.get('phase');
    const tab = params.get('tab');
    return {
      name: 'run',
      runId,
      taskId: task !== null && TASK_ID_RE.test(task) ? task : null,
      phase: phase !== null && phase !== '' ? phase : 'all',
      tab: RUN_TABS.find((t) => t === tab) ?? null,
    };
  }
  if (
    segments.length === 4 &&
    segments[1] === 'runs' &&
    RUN_ID_RE.test(segments[2] ?? '') &&
    segments[3] === 'plan'
  ) {
    return { name: 'plan', runId: segments[2] ?? '' };
  }

  return { name: 'not_found' };
}

export function navigate(path: string, opts?: { replace?: boolean }): void {
  if (opts?.replace) {
    window.history.replaceState({}, '', path);
  } else {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

function getSnapshot(): string {
  return window.location.pathname + window.location.search;
}

export function useRoute(): Route {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  const route = useMemo(() => matchRoute(snapshot), [snapshot]);

  useEffect(() => {
    if (route.name === 'redirect') {
      navigate('/runs', { replace: true });
    }
  }, [route]);

  return route;
}
