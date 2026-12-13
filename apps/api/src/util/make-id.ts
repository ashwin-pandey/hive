import { ID_ALPHABET } from '@orch/core/enums';
import type { Rng } from '@orch/core/ports';

export function makeId(prefix: string, length: number, rng: Rng, exists: (id: string) => boolean): string {
  for (let attempt = 0; attempt < 5; attempt++) {
    let id = prefix;
    for (let i = 0; i < length; i++) id += ID_ALPHABET[rng.nextInt(32)];
    if (!exists(id)) return id;
  }
  throw new Error('could not generate a unique id after 5 attempts');
}
