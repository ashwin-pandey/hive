import type { Config, Fs } from '@orch/core/ports';

type Kind = 'string' | 'number' | 'boolean' | 'array' | 'null' | 'object';

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function kindOf(v: unknown): Kind {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  return typeof v as 'string' | 'number' | 'boolean';
}

/** Walks the file object against the defaults (in place on `target`, a private copy of the defaults). */
function mergeInto(target: Record<string, unknown>, file: Record<string, unknown>, path: string, top: boolean): void {
  for (const key of Object.keys(file)) {
    if (top && key === 'home') continue; // home always comes from ORCH_HOME or the defaults
    const p = `${path}.${key}`;
    if (!Object.prototype.hasOwnProperty.call(target, key)) throw new Error(`${p}: unknown key`);
    const def = target[key];
    const val = file[key];
    if (isObject(def)) {
      if (!isObject(val)) throw new Error(`${p}: expected object`);
      mergeInto(def, val, p, false);
    } else if (def === null) {
      if (val !== null && !Array.isArray(val) && typeof val !== 'number') throw new Error(`${p}: expected null`);
      target[key] = val;
    } else if (Array.isArray(def)) {
      if (!Array.isArray(val)) throw new Error(`${p}: expected array`);
      target[key] = val;
    } else {
      if (kindOf(val) !== kindOf(def)) throw new Error(`${p}: expected ${kindOf(def)}`);
      target[key] = val;
    }
  }
}

export async function loadConfig(a: { fs: Fs; env: Record<string, string | undefined>; defaults: Config; homeDir: string }): Promise<Config> {
  const raw = a.env.ORCH_HOME ?? a.defaults.home;
  const home = raw === '~' ? a.homeDir : raw.startsWith('~/') ? a.homeDir + raw.slice(1) : raw;

  // Private copy of the defaults so the caller's object is never mutated.
  const out = JSON.parse(JSON.stringify(a.defaults)) as Record<string, unknown>;
  out.home = home;

  const file = `${home}/config.json`;
  if (!(await a.fs.exists(file))) return out as unknown as Config;

  const text = await a.fs.readFile(file);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('config.json is not valid JSON');
  }
  if (!isObject(parsed)) throw new Error('config: expected object');

  mergeInto(out, parsed, 'config', true);
  return out as unknown as Config;
}
