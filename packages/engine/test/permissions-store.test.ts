import { describe, expect, it } from 'vitest';
import { createPermissionsStore } from '../src/permissions-store';

function memFs(files: Record<string, string> = {}) {
  const f = { ...files };
  return {
    files: f,
    readFile: async (p: string) => { if (!(p in f)) throw new Error('ENOENT'); return f[p]!; },
    writeFile: async (p: string, d: string) => { f[p] = d; },
    exists: async (p: string) => p in f,
    mkdir: async () => undefined,
    rm: async (p: string) => { delete f[p]; },
    rename: async (a: string, b: string) => { f[b] = f[a]!; delete f[a]; },
  } as never;
}

describe('permissions store', () => {
  it('starts with every group on and no custom rules', async () => {
    const s = await createPermissionsStore({ fs: memFs(), home: '/h' });
    expect(s.get().groups.every((g) => g.enabled)).toBe(true);
    expect(s.get().custom).toEqual([]);
    expect(s.settings()).toMatchObject({ disabled_groups: [], custom: [] });
  });
  it('saves, reloads from disk and resets', async () => {
    const fs = memFs();
    const s = await createPermissionsStore({ fs, home: '/h' });
    await s.set({ disabled_groups: ['make', 'make'], custom: [' Bash(npm run e2e*) ', ''] });
    expect(s.settings()).toMatchObject({ disabled_groups: ['make'], custom: ['Bash(npm run e2e*)'] });
    expect(s.get().groups.find((g) => g.id === 'make')?.enabled).toBe(false);
    const again = await createPermissionsStore({ fs, home: '/h' });
    expect(again.settings()).toMatchObject({ disabled_groups: ['make'], custom: ['Bash(npm run e2e*)'] });
    await again.reset();
    expect(again.settings()).toMatchObject({ disabled_groups: [], custom: [] });
  });
  it('rejects bad input without changing anything, naming the field', async () => {
    const s = await createPermissionsStore({ fs: memFs(), home: '/h' });
    await expect(s.set({ disabled_groups: [], custom: ['Bash(git push*)'] })).rejects.toMatchObject({ name: 'PermissionsError', field: 'custom' });
    await expect(s.set({ disabled_groups: ['zzz'], custom: [] })).rejects.toMatchObject({ field: 'disabled_groups' });
    expect(s.settings()).toMatchObject({ disabled_groups: [], custom: [] });
  });
  it('ignores a broken or unsafe file on disk with a warning', async () => {
    const warns: string[] = [];
    const s = await createPermissionsStore({ fs: memFs({ '/h/permissions.json': '{"custom":["Bash(sudo x)"]}' }), home: '/h', warn: (m) => warns.push(m) });
    expect(s.settings().custom).toEqual([]);
    expect(warns).toHaveLength(1);
  });
});

describe('default preset', () => {
  it('defaults to standard, is saved, survives a reload and resets', async () => {
    const fs = memFs();
    const s = await createPermissionsStore({ fs, home: '/h' });
    expect(s.get().default_preset).toBe('standard');
    await s.set({ disabled_groups: [], custom: [], default_preset: 'strict' });
    expect(s.get().default_preset).toBe('strict');
    expect((await createPermissionsStore({ fs, home: '/h' })).get().default_preset).toBe('strict');
    await s.set({ disabled_groups: [], custom: [] });
    expect(s.get().default_preset).toBe('strict');
    await s.reset();
    expect(s.get().default_preset).toBe('standard');
  });
});
