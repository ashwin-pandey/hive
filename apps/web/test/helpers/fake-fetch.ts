import { loadFixture } from './fixtures';
import type { Fixture, FixtureName } from './fixtures';

export interface FakeReply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}
export interface RecordedCall {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}
export interface FakeFetch {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  calls: RecordedCall[];
}

/**
 * Fake fetch keyed on `METHOD path` (path includes /v1 and the query string).
 * `extra` entries win over fixture responses. A reply may be a function of the recorded call.
 * Unknown keys answer 404 application/problem+json.
 */
export function makeFakeFetch(
  source: Fixture | FixtureName,
  extra: Record<string, FakeReply | ((call: RecordedCall) => FakeReply)> = {},
): FakeFetch {
  const fixture = typeof source === 'string' ? loadFixture(source) : source;
  const calls: RecordedCall[] = [];
  const fetchFn = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {};
    const raw = (init.headers ?? {}) as Record<string, string>;
    for (const [k, v] of Object.entries(raw)) headers[k] = v;
    const call: RecordedCall = {
      method,
      url: input,
      headers,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const key = `${method} ${input}`;
    let reply: FakeReply | undefined;
    const hit = extra[key];
    if (hit !== undefined) reply = typeof hit === 'function' ? hit(call) : hit;
    else {
      const f = fixture.responses.find((r) => method === 'GET' && r.path === input);
      if (f) reply = { status: f.status, body: f.body, ...(f.headers ? { headers: f.headers } : {}) };
    }
    if (!reply) {
      reply = {
        status: 404,
        body: { type: 'https://orch.local/errors/not_found', title: 'Not found', status: 404, code: 'not_found', detail: `No fixture for ${key}`, retryable: false, request_id: 'req_test' },
      };
    }
    const isProblem = reply.status >= 400;
    const hdrs: Record<string, string> = { 'Content-Type': isProblem ? 'application/problem+json' : 'application/json', ...(reply.headers ?? {}) };
    if (reply.status === 204 || reply.body === undefined) return new Response(null, { status: reply.status, headers: hdrs });
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: hdrs });
  };
  return { fetch: fetchFn, calls };
}

export function problem(status: number, code: string, detail: string, more: Record<string, unknown> = {}): FakeReply {
  return {
    status,
    body: { type: `https://orch.local/errors/${code}`, title: code, status, code, detail, retryable: false, request_id: 'req_test', ...more },
  };
}
