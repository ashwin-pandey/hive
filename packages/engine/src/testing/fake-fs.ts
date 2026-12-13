// In-memory Fs for tests. Paths are plain strings with '/' separators; directories are implicit
// (a directory exists when it is listed in `dirs` or when some file lives below it).
import type { Fs, FsStat } from '@orch/core/ports';

export interface FakeFs extends Fs {
  files: Map<string, string>;
  dirs: Set<string>;
  mtimes: Map<string, number>;
}

function enoent(path: string): Error {
  return new Error(`ENOENT: ${path}`);
}

/** Every ancestor of `path` except the root, nearest first. */
function parentsOf(path: string): string[] {
  const out: string[] = [];
  let i = path.lastIndexOf('/');
  while (i > 0) {
    out.push(path.slice(0, i));
    i = path.lastIndexOf('/', i - 1);
  }
  return out;
}

export function createFakeFs(initial: Record<string, string> = {}): FakeFs {
  const files = new Map<string, string>(Object.entries(initial));
  const dirs = new Set<string>();
  const mtimes = new Map<string, number>();

  const under = (p: string): string => (p.endsWith('/') ? p : `${p}/`);

  const hasFilesUnder = (p: string): boolean => {
    const prefix = under(p);
    for (const key of files.keys()) {
      if (key.startsWith(prefix)) return true;
    }
    return false;
  };

  const existsSync = (p: string): boolean => files.has(p) || dirs.has(p) || hasFilesUnder(p);

  const fs: FakeFs = {
    files,
    dirs,
    mtimes,

    async readFile(path: string): Promise<string> {
      const text = files.get(path);
      if (text === undefined) throw enoent(path);
      return text;
    },

    async writeFile(path: string, data: string): Promise<void> {
      files.set(path, data);
    },

    async appendFile(path: string, data: string): Promise<void> {
      files.set(path, (files.get(path) ?? '') + data);
    },

    async exists(path: string): Promise<boolean> {
      return existsSync(path);
    },

    async mkdir(path: string, opts?: { recursive?: boolean }): Promise<void> {
      dirs.add(path);
      if (opts?.recursive) {
        for (const parent of parentsOf(path)) dirs.add(parent);
      }
    },

    async readdir(path: string): Promise<string[]> {
      const prefix = under(path);
      const names = new Set<string>();
      const take = (key: string): void => {
        if (key.startsWith(prefix) && key.length > prefix.length) {
          names.add(key.slice(prefix.length).split('/')[0]);
        }
      };
      for (const key of files.keys()) take(key);
      for (const key of dirs) take(key);
      return [...names].sort();
    },

    async rm(path: string, opts?: { recursive?: boolean; force?: boolean }): Promise<void> {
      if (!existsSync(path) && !opts?.force) throw enoent(path);
      files.delete(path);
      mtimes.delete(path);
      if (opts?.recursive) {
        const prefix = under(path);
        for (const key of [...files.keys()]) {
          if (key.startsWith(prefix)) {
            files.delete(key);
            mtimes.delete(key);
          }
        }
        for (const dir of [...dirs]) {
          if (dir === path || dir.startsWith(prefix)) dirs.delete(dir);
        }
      }
    },

    async rename(from: string, to: string): Promise<void> {
      const text = files.get(from);
      if (text === undefined) throw enoent(from);
      files.delete(from);
      files.set(to, text);
      const mtime = mtimes.get(from);
      mtimes.delete(from);
      if (mtime === undefined) mtimes.delete(to);
      else mtimes.set(to, mtime);
    },

    async stat(path: string): Promise<FsStat> {
      const text = files.get(path);
      if (text !== undefined) {
        return { size: text.length, mtimeMs: mtimes.get(path) ?? 0, isDirectory: false };
      }
      if (existsSync(path)) return { size: 0, mtimeMs: 0, isDirectory: true };
      throw enoent(path);
    },
  };

  return fs;
}
