import type { Requester } from './request';
import type { CreateRunRequest, Page, PlanBody, PlanDetail, Run, RunState } from './types';

export interface RunsApi {
  listRuns(q: { limit: number; offset: number; state?: RunState }): Promise<Page<Run>>;
  getRun(runId: string): Promise<Run>;
  createRun(body: CreateRunRequest, idempotencyKey: string): Promise<Run>;
  pauseRun(runId: string): Promise<Run>;
  resumeRun(runId: string): Promise<Run>;
  cancelRun(runId: string): Promise<Run>;
  getPlan(runId: string, version?: number): Promise<PlanDetail>;
  putPlan(runId: string, body: PlanBody, etag: string): Promise<PlanDetail>;
  revisePlan(runId: string, instruction: string): Promise<Run>;
  approvePlan(runId: string, etag: string): Promise<Run>;
}

export function createRunsApi(request: Requester): RunsApi {
  return {
    listRuns(q) {
      return request<Page<Run>>('GET', '/runs', {
        query: { limit: q.limit, offset: q.offset, state: q.state },
      });
    },

    getRun(runId) {
      return request<Run>('GET', `/runs/${runId}`);
    },

    createRun(body, idempotencyKey) {
      return request<Run>('POST', '/runs', {
        body,
        headers: { 'Idempotency-Key': idempotencyKey },
      });
    },

    pauseRun(runId) {
      return request<Run>('POST', `/runs/${runId}/pause`);
    },

    resumeRun(runId) {
      return request<Run>('POST', `/runs/${runId}/resume`);
    },

    cancelRun(runId) {
      return request<Run>('POST', `/runs/${runId}/cancel`);
    },

    getPlan(runId, version) {
      if (typeof version === 'number') {
        return request<PlanDetail>('GET', `/runs/${runId}/plan`, { query: { version } });
      }
      return request<PlanDetail>('GET', `/runs/${runId}/plan`);
    },

    putPlan(runId, body, etag) {
      return request<PlanDetail>('PUT', `/runs/${runId}/plan`, {
        body: { body },
        headers: { 'If-Match': etag },
      });
    },

    revisePlan(runId, instruction) {
      return request<Run>('POST', `/runs/${runId}/plan/revise`, {
        body: { instruction },
      });
    },

    approvePlan(runId, etag) {
      return request<Run>('POST', `/runs/${runId}/plan/approve`, {
        headers: { 'If-Match': etag },
      });
    },
  };
}
