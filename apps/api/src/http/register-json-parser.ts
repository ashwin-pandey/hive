import type { FastifyInstance } from 'fastify';
import { ApiError } from '../errors/api-error';

export function registerJsonParser(app: FastifyInstance): void {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (text.trim() === '') {
      done(null, undefined);
      return;
    }
    try {
      done(null, JSON.parse(text));
    } catch {
      done(
        new ApiError('validation_failed', 'The request body is not valid JSON.', {
          fields: [{ field: 'body', message: 'Body is not valid JSON.' }],
        }),
      );
    }
  });
}
