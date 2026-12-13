import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodeFs } from '../../src/exec/node-fs';

let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'in101-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
const fs = createNodeFs();

describe('createNodeFs', () => {
  it('writeFile creates and truncates; readFile returns utf8; appendFile appends', async () => {
    const p = join(dir, 'a.txt');
    await fs.writeFile(p, 'hello é');
    await fs.writeFile(p, 'one');
    await fs.appendFile(p, '+two');
    expect(await fs.readFile(p)).toBe('one+two');
    expect(readFileSync(p, 'utf8')).toBe('one+two');
  });

  it('readFile rejects when the file is missing and exists() is false', async () => {
    await expect(fs.readFile(join(dir, 'nope'))).rejects.toBeInstanceOf(Error);
    expect(await fs.exists(join(dir, 'nope'))).toBe(false);
    writeFileSync(join(dir, 'yes'), '');
    expect(await fs.exists(join(dir, 'yes'))).toBe(true);
  });

  it('mkdir recursive creates parents; without recursive a missing parent rejects', async () => {
    await fs.mkdir(join(dir, 'a/b/c'), { recursive: true });
    expect(await fs.exists(join(dir, 'a/b/c'))).toBe(true);
    await expect(fs.mkdir(join(dir, 'x/y'))).rejects.toBeInstanceOf(Error);
    await fs.mkdir(join(dir, 'a/b/c'), { recursive: true });
  });

  it('readdir returns names only, sorted ascending', async () => {
    writeFileSync(join(dir, 'b'), '');
    writeFileSync(join(dir, 'a'), '');
    mkdirSync(join(dir, 'c'));
    expect(await fs.readdir(dir)).toEqual(['a', 'b', 'c']);
  });

  it('stat reports size, mtimeMs and isDirectory; a missing path rejects', async () => {
    writeFileSync(join(dir, 'f'), 'abcd');
    const f = await fs.stat(join(dir, 'f'));
    expect(f.size).toBe(4);
    expect(f.isDirectory).toBe(false);
    expect(f.mtimeMs).toBeGreaterThan(0);
    expect((await fs.stat(dir)).isDirectory).toBe(true);
    await expect(fs.stat(join(dir, 'missing'))).rejects.toBeInstanceOf(Error);
  });

  it('rename moves a file; rm recursive removes a tree; rm force ignores a missing path', async () => {
    writeFileSync(join(dir, 'old'), 'x');
    await fs.rename(join(dir, 'old'), join(dir, 'new'));
    expect(await fs.exists(join(dir, 'old'))).toBe(false);
    expect(await fs.readFile(join(dir, 'new'))).toBe('x');
    await fs.mkdir(join(dir, 't/u'), { recursive: true });
    await fs.rm(join(dir, 't'), { recursive: true });
    expect(await fs.exists(join(dir, 't'))).toBe(false);
    await fs.rm(join(dir, 'gone'), { force: true });
    await expect(fs.rm(join(dir, 'gone'))).rejects.toBeInstanceOf(Error);
  });
});
