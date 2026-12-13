import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Logger } from '@orch/core/ports';
import type { ErrorCode } from './error-catalog';
import { ApiError } from './api-error';
import { buildProblem } from './problem-body';

export function createErrorHandler(log: Logger): (error: Error, request: FastifyRequest, reply: FastifyReply) => FastifyReply {
  return (error, request, reply) => {
    let code: ErrorCode;
    let detail: string;
    let extras: Record<string, unknown> = {};
    const statusCode = (error as { statusCode?: unknown }).statusCode;
    if (error instanceof ApiError) {
      code = error.code;
      detail = error.message;
      extras = error.extras;
    } else if (statusCode === 413) {
      code = 'payload_too_large';
      detail = 'The request body exceeds 1 MiB.';
    } else if (statusCode === 400 || statusCode === 415) {
      code = 'validation_failed';
      detail = 'The request body is not valid JSON or has the wrong content type.';
      extras = { fields: [{ field: 'body', message: 'Send a JSON body with Content-Type: application/json.' }] };
    } else {
      code = 'internal_error';
      detail = 'An unexpected error occurred. See the service log with the request id.';
      log.error('request failed', { request_id: request.id, error: String(error.message).slice(0, 200) });
    }
    const { status, body } = buildProblem(code, detail, request.id, extras);
    if (typeof extras.retry_after_s === 'number') reply.header('Retry-After', String(extras.retry_after_s));
    return reply.status(status).header('Content-Type', 'application/problem+json; charset=utf-8').send(JSON.stringify(body));
  };
}
