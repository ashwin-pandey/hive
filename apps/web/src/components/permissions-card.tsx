import { useEffect, useState } from 'react';
import { Loader } from './loader';
import type { ReactElement } from 'react';
import { errorDetail } from '../api/api-error';
import { useApi } from '../api/use-api';
import type { Permissions } from '../api/types';

/** What the Standard preset may do: switch each group on or off, and add commands of your own. Applies to sessions that start after you save. */
export function PermissionsCard(): ReactElement {
  const api = useApi();
  const [saved, setSaved] = useState<Permissions | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [defaultPreset, setDefaultPreset] = useState<'strict' | 'standard'>('standard');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  function adopt(p: Permissions): void {
    setSaved(p);
    setOff(p.groups.filter((g) => !g.enabled).map((g) => g.id));
    setCustom(p.custom.join('\n'));
    setDefaultPreset(p.default_preset);
  }

  useEffect(() => {
    let alive = true;
    api.getPermissions().then(
      (p) => { if (alive) adopt(p); },
      (e: unknown) => { if (alive) setLoadError(errorDetail(e)); },
    );
    return () => { alive = false; };
  }, [api]);

  if (loadError !== null) {
    return <section className="card" data-testid="permissions-card"><h2>Permissions</h2><p role="alert" data-testid="permissions-load-error">{loadError}</p></section>;
  }
  if (saved === null) return <section className="card" data-testid="permissions-card"><h2>Permissions</h2><p className="muted">Loading…</p></section>;

  const customList = custom.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const dirty = JSON.stringify([...off].sort()) !== JSON.stringify(saved.groups.filter((g) => !g.enabled).map((g) => g.id).sort())
    || JSON.stringify(customList) !== JSON.stringify(saved.custom)
    || defaultPreset !== saved.default_preset;
  const isDefault = off.length === 0 && customList.length === 0 && defaultPreset === 'standard';

  async function run(action: () => Promise<Permissions>): Promise<void> {
    setBusy(true);
    try {
      adopt(await action());
      setError(null);
      setDone(true);
    } catch (e) {
      setError(errorDetail(e));
      setDone(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack" style={{ gap: 12, marginBottom: 16 }} data-testid="permissions-card">
      <div className="row wrapf">
        <h2>Permissions</h2>
        <span className="sp" />
        <span className="chip" data-testid="permissions-state">{isDefault ? 'Default' : 'Customised'}</span>
      </div>
      <div className="row wrapf" style={{ gap: 10 }}>
        <strong>New runs start with</strong>
        <div className="seg" role="group" aria-label="Default permissions for new runs" data-testid="perm-default-preset">
          {(['strict', 'standard'] as const).map((k) => (
            <button key={k} type="button" data-testid={'perm-default-' + k} aria-pressed={defaultPreset === k} onClick={() => { setDefaultPreset(k); setDone(false); }}>
              {k === 'strict' ? 'Strict' : 'Standard'}
            </button>
          ))}
        </div>
        <span className="muted">You can still change it when you start a run.</span>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        What agents may run on top of Strict when a run uses the Standard permission setting (the switches below). Strict stays as it is.
        Hive always blocks git writes, <code>gh</code>, network tools, shells, <code>rm</code> and secret files, whatever you switch on here.
        Changes apply to sessions that start after you save.
      </p>
      <div className="stack" style={{ gap: 8 }}>
        {saved.groups.map((g) => (
          <label key={g.id} className="row" style={{ gap: 10, alignItems: 'flex-start' }} data-testid={'perm-group-' + g.id}>
            <input
              type="checkbox"
              data-testid={'perm-toggle-' + g.id}
              checked={!off.includes(g.id)}
              onChange={(e) => { setOff(e.target.checked ? off.filter((x) => x !== g.id) : [...off, g.id]); setDone(false); }}
            />
            <span>
              <strong>{g.label}</strong>
              <span className="muted" style={{ display: 'block' }}>{g.description}</span>
              <code className="mono muted" style={{ fontSize: 11 }}>{g.rules.map((r) => r.replace(/^Bash\(|\)$/g, '')).join('  ·  ')}</code>
            </span>
          </label>
        ))}
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <label htmlFor="perm-custom"><strong>Your own commands</strong></label>
        <span className="muted">One per line, as <code>Bash(command)</code>. A trailing <code>*</code> allows any arguments, for example <code>Bash(npm run e2e*)</code>.</span>
        <textarea
          id="perm-custom"
          data-testid="perm-custom"
          className="m"
          spellCheck={false}
          rows={4}
          value={custom}
          onChange={(e) => { setCustom(e.target.value); setDone(false); }}
          style={{ width: '100%', fontFamily: 'var(--mono, ui-monospace, monospace)', fontSize: 12.5 }}
        />
      </div>
      <div className="row wrapf" style={{ gap: 8 }}>
        <button type="button" className="btn btn-blue" data-testid="perm-save" disabled={!dirty || busy} onClick={() => void run(() => api.putPermissions({ disabled_groups: off, custom: customList, default_preset: defaultPreset }))}>
          <Loader active={busy} size={20} label="Saving" />
          Save permissions
        </button>
        <button type="button" className="btn" data-testid="perm-discard" disabled={!dirty || busy} onClick={() => { adopt(saved); setError(null); }}>
          Discard changes
        </button>
        <button type="button" className="btn" data-testid="perm-reset" disabled={(isDefault && !dirty) || busy} onClick={() => void run(() => api.resetPermissions())}>
          Reset to default
        </button>
        {done ? <span className="muted" data-testid="perm-saved">Saved. New sessions use it.</span> : null}
      </div>
      {error !== null ? <p role="alert" data-testid="perm-error" style={{ margin: 0 }}>{error}</p> : null}
    </section>
  );
}
