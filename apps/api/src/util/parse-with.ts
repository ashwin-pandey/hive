import type { ZodType } from 'zod';
import { ApiError } from '../errors/api-error';

export function parseWith<T>(schema: ZodType<T>, value: unknown, emptyPathField = 'body'): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields = r.error.issues.map((i) => ({
    field: i.path.length > 0 ? i.path.map(String).join('.') : emptyPathField,
    message: i.message,
  }));
  throw new ApiError('validation_failed', 'The request is invalid.', { fields });
}
