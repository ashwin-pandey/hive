import { useState } from 'react';
import type { ReactElement } from 'react';
import type { ModelAlias, PatchProfileRequest, Profile, ProfileState, Provider, Role } from '../api/types';
import { PROVIDERS } from '../lib/providers';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { useAccountModels, withCurrent } from '../state/use-account-models';

const MODELS: ModelAlias[] = ['opus', 'sonnet', 'haiku'];
const MODEL_LABEL: Record<ModelAlias, string> = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' };
const ROLE_ORDER: Role[] = ['planner', 'builder', 'qa'];
const ROLE_LABEL: Record<Role, string> = { planner: 'Planner', builder: 'Builder', qa: 'QA' };

export function ProfilesList(props: { accountId: string; profiles: Profile[]; provider?: Provider }): ReactElement {
  const info = PROVIDERS[props.provider ?? 'claude_code'];
  const api = useApi();
  const { state, dispatch } = useStore();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const found = useAccountModels(props.accountId);

  const rows = props.profiles.filter((p) => p.account_id === props.accountId);

  function setRowError(id: string, message: string | null): void {
    setErrors((prev) => {
      const next = { ...prev };
      if (message === null) delete next[id];
      else next[id] = message;
      return next;
    });
  }

  async function toggle(p: Profile): Promise<void> {
    const nextState: ProfileState = p.state === 'active' ? 'disabled' : 'active';
    setRowError(p.id, null);
    try {
      const updated = await api.patchProfile(p.id, { state: nextState });
      dispatch({
        type: 'snapshot',
        patch: { profiles: { [p.id]: updated } },
        startedAtEventId: state.lastEventId,
      });
    } catch (e) {
      setRowError(p.id, errorMessage(e));
    }
  }

  async function patch(p: Profile, body: PatchProfileRequest): Promise<void> {
    setRowError(p.id, null);
    try {
      const updated = await api.patchProfile(p.id, body);
      dispatch({ type: 'snapshot', patch: { profiles: { [p.id]: updated } }, startedAtEventId: state.lastEventId });
    } catch (e) {
      setRowError(p.id, errorMessage(e));
    }
  }

  function toggleRole(p: Profile, role: Role): void {
    const next = ROLE_ORDER.filter((r) => (r === role ? !p.roles.includes(r) : p.roles.includes(r)));
    if (next.length === 0) {
      setRowError(p.id, 'A model needs at least one role. Remove it instead.');
      return;
    }
    void patch(p, { roles: next });
  }

  async function remove(p: Profile): Promise<void> {
    setRowError(p.id, null);
    try {
      await api.deleteProfile(p.id);
    } catch (e) {
      setRowError(p.id, errorMessage(e));
    }
  }

  return (
    <ul className="stack" style={{ gap: 0, listStyle: 'none', padding: 0, margin: 0 }} data-testid={'profiles-' + props.accountId}>
      {rows.map((p) => (
        <li key={p.id} className="profile-row" data-testid={'profile-row-' + p.id}>
          <div className="pf-model">
            <label htmlFor={'profile-model-' + p.id}>
              Model <span className="muted" style={{ fontWeight: 400 }} data-testid={'profile-label-' + p.id}>· {p.label}</span>
            </label>
            {found.models !== null ? (
              <select
                id={'profile-model-' + p.id}
                data-testid={'profile-model-' + p.id}
                value={p.model}
                onChange={(e) => void patch(p, { model: e.target.value as ModelAlias })}
              >
                {withCurrent(found.models, p.model).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label === m.id ? m.id : `${m.label} (${m.id})`}
                  </option>
                ))}
              </select>
            ) : info.fixedModels ? (
              <select
                id={'profile-model-' + p.id}
                data-testid={'profile-model-' + p.id}
                value={p.model}
                onChange={(e) => void patch(p, { model: e.target.value as ModelAlias })}
              >
                {MODELS.map((m) => (
                  <option key={m} value={m}>
                    {MODEL_LABEL[m]}{m === 'opus' ? ' · best for planning' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  id={'profile-model-' + p.id}
                  data-testid={'profile-model-' + p.id}
                  type="text"
                  list={'models-' + p.id}
                  autoComplete="off"
                  spellCheck={false}
                  defaultValue={p.model}
                  key={p.model}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== '' && v !== p.model) void patch(p, { model: v });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                />
                <datalist id={'models-' + p.id}>
                  {info.modelSuggestions.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </>
            )}
          </div>
          <div>
            <label>Roles</label>
            <div className="row" style={{ gap: 6 }}>
              {ROLE_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="pill"
                  aria-pressed={p.roles.includes(r)}
                  data-testid={'profile-role-' + p.id + '-' + r}
                  onClick={() => toggleRole(p, r)}
                >
                  {ROLE_LABEL[r]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label>This model</label>
            <span className="step">
              <button
                type="button"
                aria-label="Fewer parallel sessions"
                data-testid={'profile-max-dec-' + p.id}
                disabled={p.max_parallel <= 1}
                onClick={() => void patch(p, { max_parallel: p.max_parallel - 1 })}
              >
                -
              </button>
              <b className="mono" data-testid={'profile-max-' + p.id}>{`max ${p.max_parallel}`}</b>
              <button
                type="button"
                aria-label="More parallel sessions"
                data-testid={'profile-max-inc-' + p.id}
                onClick={() => void patch(p, { max_parallel: p.max_parallel + 1 })}
              >
                +
              </button>
            </span>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn btn-secondary sm" data-testid={'profile-toggle-' + p.id} onClick={() => void toggle(p)}>
              {p.state === 'active' ? 'Disable' : 'Enable'}
            </button>
            <button
              type="button"
              className="btn btn-destructive sm"
              data-testid={'profile-delete-' + p.id}
              onClick={() => void remove(p)}
            >
              Remove model
            </button>
          </div>
          {errors[p.id] !== undefined ? (
            <p role="alert" data-testid={'profile-error-' + p.id} style={{ flexBasis: '100%' }}>
              {errors[p.id]}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
