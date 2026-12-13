import * as fsp from 'node:fs/promises';
import type { Fs } from '@orch/core/ports';

/** Real file system implementing the `Fs` port. Test helper only. */
export function makeNodeFs(): Fs {
  return {
    readFile: (p) => fsp.readFile(p, 'utf8'),
    writeFile: (p, d) => fsp.writeFile(p, d),
    appendFile: (p, d) => fsp.appendFile(p, d),
    exists: async (p) => {
      try {
        await fsp.access(p);
        return true;
      } catch {
        return false;
      }
    },
    mkdir: async (p, o) => {
      await fsp.mkdir(p, { recursive: o?.recursive ?? false });
    },
    readdir: async (p) => (await fsp.readdir(p)).sort(),
    rm: (p, o) => fsp.rm(p, { recursive: o?.recursive ?? false, force: o?.force ?? false }),
    rename: (a, b) => fsp.rename(a, b),
    stat: async (p) => {
      const s = await fsp.stat(p);
      return { size: s.size, mtimeMs: s.mtimeMs, isDirectory: s.isDirectory() };
    },
  };
}
