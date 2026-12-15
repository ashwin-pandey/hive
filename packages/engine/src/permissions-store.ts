import type { Fs } from '@orch/core/ports';
import { PERMISSION_GROUPS, type PermissionSettings } from '@orch/policy/strict-preset';
import { permissionSettingsProblem } from '@orch/policy/check-custom-rule';

export interface PermissionsView {
  groups: { id: string; label: string; description: string; rules: string[]; enabled: boolean }[];
  custom: string[];
  default_preset: 'strict' | 'standard';
}

export interface PermissionsStore {
  get(): PermissionsView;
  /** The settings the policy reads for each new session. */
  settings(): PermissionSettings;
  set(input: PermissionSettings): Promise<PermissionsView>;
  reset(): Promise<PermissionsView>;
}

export class PermissionsError extends Error {
  override readonly name = 'PermissionsError';
  constructor(message: string, readonly field: string) { super(message); }
}

const IDS = PERMISSION_GROUPS.map((g) => g.id);

/** The Standard preset's switches and the person's own allow rules, saved in <home>/permissions.json. New sessions read them live. */
export async function createPermissionsStore(a: { fs: Fs; home: string; warn?: (msg: string) => void }): Promise<PermissionsStore> {
  const file = a.home + '/permissions.json';
  let current: PermissionSettings & { default_preset: 'strict' | 'standard' } = { disabled_groups: [], custom: [], default_preset: 'standard' };

  if (await a.fs.exists(file)) {
    try {
      const raw = JSON.parse(await a.fs.readFile(file)) as Partial<PermissionSettings>;
      const candidate = { disabled_groups: raw.disabled_groups ?? [], custom: raw.custom ?? [], default_preset: raw.default_preset === 'strict' ? ('strict' as const) : ('standard' as const) };
      const problem = permissionSettingsProblem(candidate, IDS);
      if (problem === null) current = candidate;
      else a.warn?.('permissions file ignored: ' + problem.message);
    } catch (e) {
      a.warn?.('permissions file ignored: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  const view = (): PermissionsView => ({
    groups: PERMISSION_GROUPS.map((g) => ({ ...g, rules: [...g.rules], enabled: !current.disabled_groups.includes(g.id) })),
    custom: [...current.custom],
    default_preset: current.default_preset,
  });

  return {
    get: view,
    settings: () => current,
    async set(input: PermissionSettings): Promise<PermissionsView> {
      const next = {
        disabled_groups: [...new Set(input.disabled_groups)],
        custom: [...new Set(input.custom.map((r) => r.trim()).filter((r) => r !== ''))],
        default_preset: input.default_preset ?? current.default_preset,
      };
      const problem = permissionSettingsProblem(next, IDS);
      if (problem !== null) throw new PermissionsError(problem.message, problem.field);
      await a.fs.mkdir(a.home, { recursive: true });
      await a.fs.writeFile(file + '.tmp', JSON.stringify(next, null, 2));
      await a.fs.rename(file + '.tmp', file);
      current = next;
      return view();
    },
    async reset(): Promise<PermissionsView> {
      await a.fs.rm(file, { force: true });
      current = { disabled_groups: [], custom: [], default_preset: 'standard' };
      return view();
    },
  };
}
