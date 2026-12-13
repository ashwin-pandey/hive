import type { Fs } from '@orch/core/ports';
import * as fsp from 'node:fs/promises';

/** Production implementation of the `Fs` port over `node:fs/promises`. */
export function createNodeFs(): Fs {
  return {
    async readFile(path) {
      return fsp.readFile(path, 'utf8');
    },
    async writeFile(path, data) {
      await fsp.writeFile(path, data, 'utf8');
    },
    async appendFile(path, data) {
      await fsp.appendFile(path, data, 'utf8');
    },
    async exists(path) {
      try {
        await fsp.access(path);
        return true;
      } catch {
        return false;
      }
    },
    async mkdir(path, opts) {
      await fsp.mkdir(path, { recursive: opts?.recursive ?? false });
    },
    async readdir(path) {
      const names = await fsp.readdir(path);
      return names.sort();
    },
    async rm(path, opts) {
      await fsp.rm(path, {
        recursive: opts?.recursive ?? false,
        force: opts?.force ?? false,
      });
    },
    async rename(from, to) {
      await fsp.rename(from, to);
    },
    async stat(path) {
      const s = await fsp.stat(path);
      return { size: s.size, mtimeMs: s.mtimeMs, isDirectory: s.isDirectory() };
    },
  };
}
