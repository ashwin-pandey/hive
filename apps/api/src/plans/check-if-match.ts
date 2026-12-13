import { ApiError } from '../errors/api-error';

export function readIfMatch(header: unknown): string {
  if (typeof header === 'string' && header !== '') return header;
  throw new ApiError('validation_failed', 'The If-Match header is required.', { fields: [{ field: 'If-Match', message: 'Send the ETag of the plan you last read.' }] });
}

export function checkIfMatch(given: string, currentEtag: string): void {
  if (given !== currentEtag) {
    throw new ApiError('precondition_failed', 'The plan changed since you read it. Reload the plan and retry.', { current_etag: currentEtag });
  }
}
