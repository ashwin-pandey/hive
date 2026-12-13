import type { Fs } from '@orch/core/ports';

/** Parsed JSON of a file, or null when the file is missing or does not hold valid JSON. */
export async function readJsonFile(fs: Fs, path: string): Promise<unknown | null> {
  try {
    return JSON.parse(await fs.readFile(path)) as unknown;
  } catch {
    return null;
  }
}
