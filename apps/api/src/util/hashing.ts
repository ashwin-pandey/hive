import { createHash } from 'node:crypto';
import { canonicalJson } from './canonical-json';

/** Lowercase hex sha256 of the UTF-8 bytes of `text`. */
export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Strong, always-quoted ETag of a plan body: `"` + sha256 of canonical JSON + `"`. */
export function planEtag(body: unknown): string {
  return '"' + sha256Hex(canonicalJson(body)) + '"';
}

/** Idempotency request hash: sha256 of the canonical JSON of a request body (unquoted). */
export function requestHash(body: unknown): string {
  return sha256Hex(canonicalJson(body));
}
