import type { Requester } from './request';
import { createRunsApi, type RunsApi } from './runs-api';
import { createTasksApi, type TasksApi } from './tasks-api';
import { createAdminApi, type AdminApi } from './admin-api';

export type Api = RunsApi & TasksApi & AdminApi;

export function createApi(request: Requester): Api {
  return {
    ...createRunsApi(request),
    ...createTasksApi(request),
    ...createAdminApi(request),
  };
}
