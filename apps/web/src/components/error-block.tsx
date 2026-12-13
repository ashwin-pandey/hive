import type { ReactElement } from 'react';
import type { Problem } from '../api/types';
import { errorMessage } from '../api/api-error';

export function ErrorBlock(props: { problem: Problem | Error; onRetry: () => void; testid: string }): ReactElement {
  const { problem, onRetry, testid } = props;
  const message = 'detail' in problem && typeof problem.detail === 'string' ? problem.detail : errorMessage(problem);
  return (
    <div className="card" role="alert" data-testid={testid}>
      <p>{message}</p>
      <button type="button" className="btn btn-secondary" data-testid={testid + '-retry'} onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
