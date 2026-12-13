import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

const sha256 = (text: string): Buffer => createHash('sha256').update(text, 'utf8').digest();

export function tokenMatches(candidate: unknown, token: string): boolean {
  if (typeof candidate !== 'string') return false;
  return timingSafeEqual(sha256(candidate), sha256(token));
}
