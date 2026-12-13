import { ApiError } from './api-error';
import type { Problem } from './types';

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
}

export type Requester = <T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  opts?: RequestOptions,
) => Promise<T>;

function buildQuery(query: RequestOptions['query']): string {
  if (query === undefined) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function isProblemLike(v: unknown): v is Problem {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.code === 'string' && typeof o.detail === 'string' && typeof o.status === 'number';
}

export function createRequester(fetchFn: FetchFn, basePath = '/v1'): Requester {
  return async <T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> => {
    const url = basePath + path + buildQuery(opts.query);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    Object.assign(headers, opts.headers ?? {});
    const init: RequestInit = {
      method,
      credentials: 'same-origin',
      headers,
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    };

    let response: Response;
    try {
      response = await fetchFn(url, init);
    } catch {
      throw new ApiError({
        type: 'https://orch.local/errors/network_error',
        title: 'Network error',
        status: 0,
        code: 'network_error',
        detail: 'Could not reach the server.',
        retryable: true,
        request_id: '',
      });
    }

    if (response.ok) {
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    }

    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
    if (isProblemLike(parsed)) throw new ApiError(parsed);

    throw new ApiError({
      type: 'https://orch.local/errors/http_error',
      title: response.statusText || 'HTTP error',
      status: response.status,
      code: 'http_error',
      detail: 'Request failed with status ' + response.status + '.',
      retryable: response.status >= 500,
      request_id: '',
    });
  };
}
