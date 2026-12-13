import { useState } from 'react';
import type { ReactElement } from 'react';

export function ReviseBox(props: { disabled: boolean; onSubmit: (instruction: string) => void }): ReactElement {
  const { disabled, onSubmit } = props;
  const [text, setText] = useState('');

  const submit = () => {
    onSubmit(text.trim());
    setText('');
  };

  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="plan-revise-input">Ask the planner to change the plan</label>
        <textarea
          id="plan-revise-input"
          data-testid="plan-revise-input"
          className="input"
          disabled={disabled}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <button
        type="button"
        className="btn btn-secondary"
        data-testid="plan-revise-submit"
        disabled={disabled || text.trim() === ''}
        onClick={submit}
      >
        Ask planner
      </button>
    </div>
  );
}
