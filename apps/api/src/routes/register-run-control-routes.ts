import type { FastifyInstance } from 'fastify';
import type { ControlResult } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { getRunOr404, runViewOf } from './run-lookup';
import { throwControlFailure } from './throw-control-failure';

type RunControl = 'pauseRun' | 'resumeRun' | 'cancelRun';

export function registerRunControlRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'engine'>): void {
  const control = (path: string, method: RunControl): void => {
    app.post(`/v1/runs/:runId/${path}`, async (request) => {
      const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
      const result: ControlResult = await deps.engine[method](run.id as RunId);
      if (!result.ok) throwControlFailure(result, run.state);
      const fresh = getRunOr404(deps.db.read, run.id);
      return runViewOf(deps.db.read, fresh);
    });
  };
  control('pause', 'pauseRun');
  control('resume', 'resumeRun');
  control('cancel', 'cancelRun');
}
