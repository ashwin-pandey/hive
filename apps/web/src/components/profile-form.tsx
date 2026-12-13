import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import type { ModelAlias, Role, Settings } from '../api/types';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';

const MODELS: ModelAlias[] = ['sonnet', 'haiku', 'opus'];
const ROLE_ORDER: Role[] = ['planner', 'builder', 'qa'];
const ROLE_LABELS: Record<Role, string> = { planner: 'Planner', builder: 'Builder', qa: 'QA' };

function firstAllowedModel(settings: Settings | null): ModelAlias {
  const disallowed = settings?.disallowed_models ?? [];
  return MODELS.find((m) => !disallowed.includes(m)) ?? 'sonnet';
}

export function ProfileForm(props: { accountId: string; settings: Settings | null }): ReactElement {
  const api = useApi();
  const { state, dispatch } = useStore();
  const disallowed = props.settings?.disallowed_models ?? [];

  const [label, setLabel] = useState('');
  const [model, setModel] = useState<ModelAlias>(() => firstAllowedModel(props.settings));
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
    <form className="card stack" data-testid={'profile-form-' + props.accountId} onSubmit={(e) => void onSubmit(e)}>
      <label htmlFor="profile-label">Label</label>
      <input
        id="profile-label"
        data-testid="profile-label"
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />

      <label htmlFor="profile-model">Model</label>
      <select
        id="profile-model"
        data-testid="profile-model"
        value={model}
        onChange={(e) => setModel(e.target.value as ModelAlias)}
      >
        {MODELS.map((m) => (
          <option key={m} value={m} disabled={disallowed.includes(m)}>
            {m}
          </option>
        ))}
      </select>

      <fieldset className="stack">
        <legend>Roles</legend>
        {ROLE_ORDER.map((r) => (
          <label key={r} htmlFor={'profile-role-' + r}>
            <input
              id={'profile-role-' + r}
              data-testid={'profile-role-' + r}
              type="checkbox"
              checked={roles.includes(r)}
              onChange={() => toggleRole(r)}
            />{' '}
            {ROLE_LABELS[r]}
          </label>
        ))}
      </fieldset>

      <label htmlFor="profile-max-parallel">Max parallel</label>
      <input
        id="profile-max-parallel"
        data-testid="profile-max-parallel"
        type="number"
        min={1}
        value={maxParallel}
        onChange={(e) => setMaxParallel(e.target.value)}
      />

      {error !== null ? (
        <p role="alert" data-testid="profile-form-error">
          {error}
        </p>
      ) : null}

      <button type="submit" data-testid="profile-submit">
        Add profile
      </button>
    </form>
  );
}
