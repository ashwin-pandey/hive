import type { Problem } from './types';

export class ApiError extends Error {
  readonly problem: Problem;
  readonly status: number;
  readonly code: string;

  constructor(problem: Problem) {
    super(problem.detail);
    this.name = 'ApiError';
    this.problem = problem;
    this.status = problem.status;
    this.code = problem.code;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

/** The most specific message: the first field problem (for example why a command was refused), else the general detail. */
export function errorDetail(e: unknown): string {
  if (e instanceof ApiError) return e.problem.fields?.[0]?.message ?? e.problem.detail;
  return errorMessage(e);
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.problem.detail;
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}
