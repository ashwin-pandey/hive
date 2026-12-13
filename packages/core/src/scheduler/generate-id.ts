import type { Rng } from '../ports';
import { ID_ALPHABET } from '../enums';

/**
 * Builds `<prefix><length random characters>`. Characters come only from the injected Rng,
 * one `nextInt(ID_ALPHABET.length)` call per character, in call order. Pure: no global randomness.
 */
export function generateId(prefix: string, length: number, rng: Rng): string {
  let out = prefix;
  for (let i = 0; i < length; i += 1) {
    out += ID_ALPHABET[rng.nextInt(ID_ALPHABET.length)];
  }
  return out;
}
