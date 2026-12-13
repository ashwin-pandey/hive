import type { ReactElement } from 'react';
import type { ProblemField } from '../api/types';

export function PlanEditor(props: {
  value: string;
  readOnly: boolean;
  errors: ProblemField[];
  onChange: (text: string) => void;
}): ReactElement {
  const { value, readOnly, errors, onChange } = props;

  let parseFailed = false;
  try {
    JSON.parse(value);
  } catch {
    parseFailed = true;
  }

  return (
    <div className="field">
      <label htmlFor="plan-editor">Plan (JSON)</label>
      <textarea
        id="plan-editor"
        data-testid="plan-editor"
        className="input mono"
        rows={24}
        spellCheck={false}
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
      />
      {parseFailed ? (
        <p role="alert" data-testid="plan-parse-error">
          The plan is not valid JSON.
        </p>
      ) : null}
      {errors.length > 0 ? (
        <ul data-testid="plan-errors">
          {errors.map((err, i) => (
            <li key={`${err.field}-${i}`}>
              {err.field}: {err.message}
            </li>
          ))}
        </ul>
      ) : null}
      {readOnly ? (
        <p className="muted" data-testid="plan-readonly">
          This plan is read-only.
        </p>
      ) : null}
    </div>
  );
}
