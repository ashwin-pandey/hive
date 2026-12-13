import type { ErrorCode } from './error-catalog';

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly extras: Record<string, unknown>;
  constructor(code: ErrorCode, detail: string, extras: Record<string, unknown> = {}) {
    super(detail);
    this.name = 'ApiError';
    this.code = code;
    this.extras = extras;
  }
}
