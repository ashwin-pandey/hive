import { ApiError } from '../errors/api-error';

function readCursor(raw: unknown, field: string): number | null {
  if (raw === undefined) return null;
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) {
    throw new ApiError('validation_failed', `${field} must be an integer of 0 or more.`, {
      fields: [{ field, message: `${field} must be an integer of 0 or more` }],
    });
  }
  return Number(raw);
}

export function resolveCursor(afterRaw: unknown, lastEventIdRaw: unknown): number | null {
  const after = readCursor(afterRaw, 'after');
  const last = readCursor(lastEventIdRaw, 'Last-Event-ID');
  return last !== null ? last : after;
}
