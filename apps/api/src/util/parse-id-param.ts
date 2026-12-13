import { ApiError } from '../errors/api-error';

export function parseIdParam(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value === 'string' && pattern.test(value)) return value;
  throw new ApiError('validation_failed', `The path parameter ${field} is malformed.`, {
    fields: [{ field, message: `${field} does not match ${pattern.source}` }],
  });
}
