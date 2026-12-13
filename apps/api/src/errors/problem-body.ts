import { ERROR_CATALOG, type ErrorCode } from './error-catalog';

export interface ProblemBody {
  type: string; title: string; status: number; code: ErrorCode; detail: string; retryable: boolean; request_id: string;
  [extra: string]: unknown;
}

export function buildProblem(code: ErrorCode, detail: string, requestId: string, extras: Record<string, unknown> = {}): { status: number; body: ProblemBody } {
  const info = ERROR_CATALOG[code];
  const body: ProblemBody = {
    type: `https://orch.local/errors/${code}`, title: info.title, status: info.http, code, detail,
    retryable: info.retryable, request_id: requestId, ...extras,
  };
  return { status: info.http, body };
}
