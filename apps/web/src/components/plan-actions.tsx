import type { ReactElement } from 'react';
import { Loader } from './loader';
import type { ProblemField } from '../api/types';

export interface PlanActionsProps {
  dirty: boolean;
  canSave: boolean;
  canApprove: boolean;
  /** Show the Approve button here. The plan screen shows it in the bar above the plan instead. Default true. */
  showApprove?: boolean;
  saving: boolean;
  approving: boolean;
  conflict: boolean;
  saveError: string | null;
  approveError: { message: string; fields: ProblemField[] } | null;
  onSave: () => void;
  onApprove: () => void;
  onReload: () => void;
}

export function PlanActions(props: PlanActionsProps): ReactElement {
  const {
    dirty,
    canSave,
    canApprove,
    showApprove = true,
    saving,
    approving,
    conflict,
    saveError,
    approveError,
    onSave,
    onApprove,
    onReload,
  } = props;

  return (
    <div className="stack">
      <button
        type="button"
        className="btn btn-secondary"
        data-testid="plan-save"
        disabled={!canSave || saving || approving}
        onClick={onSave}
      >
        <Loader active={saving} size={20} label="Saving" />Save edit
      </button>
      {showApprove ? (
      <button
        type="button"
        className="btn btn-primary"
        data-testid="plan-approve"
        disabled={!canApprove || saving || approving}
        onClick={onApprove}
      >
        <Loader active={approving} size={20} label="Approving" />Approve and start
      </button>
      ) : null}
      {dirty ? (
        <p data-testid="plan-dirty-hint" className="muted">
          Save or discard your edit first
        </p>
      ) : null}
      {conflict ? (
        <div role="alert" data-testid="plan-conflict">
          The plan changed. Reload to see the latest.{' '}
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="plan-conflict-reload"
            onClick={onReload}
          >
            Reload
          </button>
        </div>
      ) : null}
      {saveError !== null ? (
        <p role="alert" data-testid="plan-save-error">
          {saveError}
        </p>
      ) : null}
      {approveError !== null ? (
        <div role="alert" data-testid="plan-approve-error">
          <p>{approveError.message}</p>
          {approveError.fields.length > 0 ? (
            <ul>
              {approveError.fields.map((f, i) => (
                <li key={`${f.field}-${i}`}>
                  {f.field}: {f.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
