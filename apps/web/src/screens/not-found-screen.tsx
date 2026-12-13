import type { ReactElement } from 'react';
import { Link } from '../components/link';

export function NotFoundScreen(): ReactElement {
  return (
    <div className="card stack" data-testid="screen-not-found">
      <h1>Page not found</h1>
      <p>This page does not exist.</p>
      <Link to="/runs" data-testid="not-found-home">
        Back to runs
      </Link>
    </div>
  );
}
