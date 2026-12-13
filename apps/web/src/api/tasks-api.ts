import type { Requester } from './request';
import type { CheckResult, Finding, MemoryNote, Page, RetryTaskRequest, Session, SessionDetail, Task } from './types';

export interface PageQuery { limit: number; offset?: number }

export interface TasksApi {
  listTasks(runId: string, q: PageQuery): Promise<Page<Task>>;
  getTask(taskId: string): Promise<Task>;
  retryTask(taskId: string, body?: RetryTaskRequest): Promise<Task>;
  skipTask(taskId: string): Promise<Task>;
  listTaskChecks(taskId: string, q: PageQuery): Promise<Page<CheckResult>>;
  listTaskFindings(taskId: string, q: PageQuery): Promise<Page<Finding>>;
  listSessions(runId: string, q: PageQuery & { task_id?: string }): Promise<Page<Session>>;
  getSession(sessionId: string, tailLines?: number): Promise<SessionDetail>;
  listMemoryNotes(runId: string, q: PageQuery): Promise<Page<MemoryNote>>;
}

export function createTasksApi(request: Requester): TasksApi {
  return {
    listTasks(runId, q) {
      return request<Page<Task>>('GET', `/runs/${runId}/tasks`, {
        query: { limit: q.limit, offset: q.offset },
      });
    },
    getTask(taskId) {
      return request<Task>('GET', `/tasks/${taskId}`);
    },
    retryTask(taskId, body) {
      if (body === undefined) return request<Task>('POST', `/tasks/${taskId}/retry`);
      return request<Task>('POST', `/tasks/${taskId}/retry`, { body });
    },
    skipTask(taskId) {
      return request<Task>('POST', `/tasks/${taskId}/skip`);
    },
    listTaskChecks(taskId, q) {
      return request<Page<CheckResult>>('GET', `/tasks/${taskId}/checks`, {
        query: { limit: q.limit, offset: q.offset },
      });
    },
    listTaskFindings(taskId, q) {
      return request<Page<Finding>>('GET', `/tasks/${taskId}/findings`, {
        query: { limit: q.limit, offset: q.offset },
      });
    },
    listSessions(runId, q) {
      return request<Page<Session>>('GET', `/runs/${runId}/sessions`, {
        query: { limit: q.limit, offset: q.offset, task_id: q.task_id },
      });
    },
    getSession(sessionId, tailLines) {
      return request<SessionDetail>('GET', `/sessions/${sessionId}`, {
        query: { tail_lines: tailLines },
      });
    },
    listMemoryNotes(runId, q) {
      return request<Page<MemoryNote>>('GET', `/runs/${runId}/memory`, {
        query: { limit: q.limit, offset: q.offset },
      });
    },
  };
}
