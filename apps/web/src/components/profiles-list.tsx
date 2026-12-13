import { useState } from 'react';
import type { ReactElement } from 'react';
import type { Profile, ProfileState } from '../api/types';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';

export function ProfilesList(props: { accountId: string; profiles: Profile[] }): ReactElement {
  const api = useApi();
  const { state, dispatch } = useStore();
  const [errors, setErrors] = useState<Record<string, string>>({});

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

  async function remove(p: Profile): Promise<void> {
    setRowError(p.id, null);
    try {
      await api.deleteProfile(p.id);
    } catch (e) {
      setRowError(p.id, errorMessage(e));
    }
  }

  return (
    <ul className="stack" data-testid={'profiles-' + props.accountId}>
      {rows.map((p) => (
        <li key={p.id} className="cluster" data-testid={'profile-row-' + p.id}>
          <span>{p.label}</span>
          <span>{p.model}</span>
          <span>{p.roles.join(', ')}</span>
          <span>{`Max parallel: ${p.max_parallel}`}</span>
          <button type="button" data-testid={'profile-toggle-' + p.id} onClick={() => void toggle(p)}>
            {p.state === 'active' ? 'Disable' : 'Enable'}
          </button>
          <button
            type="button"
            className="btn btn-destructive"
            data-testid={'profile-delete-' + p.id}
            onClick={() => void remove(p)}
          >
            Delete
          </button>
          {errors[p.id] !== undefined ? (
            <p role="alert" data-testid={'profile-error-' + p.id}>
              {errors[p.id]}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
