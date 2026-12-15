import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import type { ModelAlias, Provider, Role, Settings } from '../api/types';
import { PROVIDERS } from '../lib/providers';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { useAccountModels } from '../state/use-account-models';

const ROLE_ORDER: Role[] = ['planner', 'builder', 'qa'];
const ROLE_LABELS: Record<Role, string> = { planner: 'Planner', builder: 'Builder', qa: 'QA' };

function firstAllowedModel(provider: Provider, settings: Settings | null): ModelAlias {
  const disallowed = settings?.disallowed_models ?? [];
  const list = PROVIDERS[provider].modelSuggestions;
  return list.find((m) => !disallowed.includes(m)) ?? list[0] ?? 'sonnet';
}

export function ProfileForm(props: { accountId: string; settings: Settings | null; provider?: Provider }): ReactElement {
  const provider = props.provider ?? 'claude_code';
  const info = PROVIDERS[provider];
  const api = useApi();
  const { state, dispatch } = useStore();
  const disallowed = props.settings?.disallowed_models ?? [];
  const found = useAccountModels(props.accountId);

  const [label, setLabel] = useState('');
  const [model, setModel] = useState<ModelAlias>(() => firstAllowedModel(provider, props.settings));
  const [roles, setRoles] = useState<Role[]>([]);
  const [maxParallel, setMaxParallel] = useState('1');
  const [error, setError] = useState<string | null>(null);

  function toggleRole(role: Role): void {
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const picked = ROLE_ORDER.filter((r) => roles.includes(r));
    if (picked.length === 0) {
      setError('Pick at least one role');
      return;
    }
    const parsed = Number(maxParallel);
    const max = Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
    try {
      const created = await api.createProfile(props.accountId, { label, model, roles: picked, max_parallel: max });
      dispatch({
        type: 'snapshot',
        patch: { profiles: { [created.id]: created } },
        startedAtEventId: state.lastEventId,
      });
      setLabel('');
      setRoles([]);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form className="pf-add" data-testid={'profile-form-' + props.accountId} onSubmit={(e) => void onSubmit(e)}>
      <div className="row wrapf" style={{ alignItems: 'flex-end', gap: 12 }}>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="profile-label">Label</label>
          <input
            id="profile-label"
            data-testid="profile-label"
            type="text"
            placeholder="for example planner-build"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="profile-model">Model</label>
          {found.models !== null ? (
            <select
              id="profile-model"
              data-testid="profile-model"
              value={found.models.some((m) => m.id === model) ? model : found.models[0]!.id}
              onChange={(e) => setModel(e.target.value as ModelAlias)}
            >
              {found.models.map((m) => (
                <option key={m.id} value={m.id} disabled={disallowed.includes(m.id)}>
                  {m.label === m.id ? m.id : `${m.label} (${m.id})`}
                </option>
              ))}
            </select>
          ) : info.fixedModels ? (
            <select
              id="profile-model"
              data-testid="profile-model"
              value={model}
              onChange={(e) => setModel(e.target.value as ModelAlias)}
            >
              {info.modelSuggestions.map((m) => (
                <option key={m} value={m} disabled={disallowed.includes(m)}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <>
              <input
                id="profile-model"
                data-testid="profile-model"
                type="text"
                list={'models-' + props.accountId}
                autoComplete="off"
                spellCheck={false}
                placeholder={info.modelSuggestions[0]}
                value={model}
                onChange={(e) => setModel(e.target.value.trim())}
              />
              <datalist id={'models-' + props.accountId}>
                {info.modelSuggestions.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </>
          )}
        </div>
        <fieldset className="pf-roles">
          <legend>Roles</legend>
          <div className="row" style={{ gap: 6 }}>
            {ROLE_ORDER.map((r) => (
              <label key={r} htmlFor={'profile-role-' + r} className="pill pill-check">
                <input
                  id={'profile-role-' + r}
                  data-testid={'profile-role-' + r}
                  type="checkbox"
                  checked={roles.includes(r)}
                  onChange={() => toggleRole(r)}
                />
                {ROLE_LABELS[r]}
              </label>
            ))}
          </div>
        </fieldset>
        <div style={{ width: 96 }}>
          <label htmlFor="profile-max-parallel">Max parallel</label>
          <input
            id="profile-max-parallel"
            data-testid="profile-max-parallel"
            type="number"
            min={1}
            value={maxParallel}
            onChange={(e) => setMaxParallel(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-secondary sm" data-testid="profile-submit">
          + Add model profile
        </button>
      </div>
      {info.modelHint !== '' ? <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>{info.modelHint}</p> : null}
      <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>
        The same model can appear more than once, each with its own roles and cap. All profiles here share the account&apos;s usage windows.
      </p>
      {error !== null ? (
        <p role="alert" data-testid="profile-form-error">
          {error}
        </p>
      ) : null}
    </form>
  );
}
