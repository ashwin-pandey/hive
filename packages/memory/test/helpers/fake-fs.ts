import type { Fs } from '@orch/core/ports';

export interface FakeFs {
  fs: Fs;
  /** path -> utf8 content. Tests may read and write it directly. */
  files: Map<string, string>;
  /** One entry per call, for example `writeFile /a/b.tmp` or `rename /a/b.tmp -> /a/b`. */
  ops: string[];
  /** When `next` is true the next rename rejects once and leaves both files unchanged. */
  failRename: { next: boolean };
}

/** In-memory Fs. Every call yields to the event loop twice first, so unguarded parallel callers interleave. */
export function createFakeFs(initial: Record<string, string> = {}): FakeFs {
  const files = new Map<string, string>(Object.entries(initial));
  const ops: string[] = [];
  const failRename = { next: false };
  const yieldTwice = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
  };
  const missing = (path: string): Error => Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' });
  const fs: Fs = {
    async readFile(path) {
      ops.push(`readFile ${path}`);
      await yieldTwice();
      const text = files.get(path);
      if (text === undefined) throw missing(path);
      return text;
    },
    async writeFile(path, data) {
      ops.push(`writeFile ${path}`);
      await yieldTwice();
      files.set(path, data);
    },
    async appendFile(path, data) {
      ops.push(`appendFile ${path}`);
      await yieldTwice();
      files.set(path, (files.get(path) ?? '') + data);
    },
    async exists(path) {
      ops.push(`exists ${path}`);
      await yieldTwice();
      return files.has(path);
    },
    async mkdir(path) {
      ops.push(`mkdir ${path}`);
      await yieldTwice();
    },
    async readdir() {
      await yieldTwice();
      return [];
    },
    async rm(path) {
      ops.push(`rm ${path}`);
      await yieldTwice();
      files.delete(path);
    },
    async rename(from, to) {
      ops.push(`rename ${from} -> ${to}`);
      await yieldTwice();
      if (failRename.next) {
        failRename.next = false;
        throw new Error('rename failed');
      }
      const text = files.get(from);
      if (text === undefined) throw missing(from);
      files.set(to, text);
      files.delete(from);
    },
    async stat(path) {
      await yieldTwice();
      const text = files.get(path);
      if (text === undefined) throw missing(path);
      return { size: text.length, mtimeMs: 0, isDirectory: false };
    },
  };
  return { fs, files, ops, failRename };
}
