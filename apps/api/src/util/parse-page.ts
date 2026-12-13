import { ApiError } from '../errors/api-error';

export interface PageOptions { defaultLimit?: number; maxLimit?: number }

function readInt(raw: unknown): number | null {
  return typeof raw === 'string' && /^[0-9]+$/.test(raw) ? Number(raw) : null;
}

export function parsePage(query: Record<string, unknown>, opts: PageOptions = {}): { limit: number; offset: number } {
  const defaultLimit = opts.defaultLimit ?? 50;
  const maxLimit = opts.maxLimit ?? 200;
  const fields: Array<{ field: string; message: string }> = [];
  let limit = defaultLimit;
  let offset = 0;
  if (query.limit !== undefined) {
    const n = readInt(query.limit);
    if (n === null || n < 1 || n > maxLimit) fields.push({ field: 'limit', message: `limit must be an integer from 1 to ${maxLimit}` });
    else limit = n;
  }
  if (query.offset !== undefined) {
    const n = readInt(query.offset);
    if (n === null) fields.push({ field: 'offset', message: 'offset must be an integer of 0 or more' });
    else offset = n;
  }
  if (fields.length > 0) throw new ApiError('validation_failed', 'Invalid paging parameters.', { fields });
  return { limit, offset };
}
