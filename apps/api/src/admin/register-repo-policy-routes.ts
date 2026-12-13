import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { RepoPolicy } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
// The bare-builtin pattern `util/*` in eslint.config.js also matches these relative paths.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseIdParam } from '../util/parse-id-param';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
import { toApiRepoPolicy } from '../views/admin-views';

const NAME = /^[A-Za-z0-9_.-]+$/;
const putPolicySchema = z.strictObject({ require_ticket: z.boolean(), test_argv: z.array(z.string()).min(1).nullable() });

export function registerRepoPolicyRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock'>): void {
  const repoOf = (params: unknown): string => {
    const p = params as Record<string, unknown>;
    return `${parseIdParam(p.owner, NAME, 'owner')}/${parseIdParam(p.repo, NAME, 'repo')}`;
  };
  app.get('/v1/repo-policies/:owner/:repo', async (request) => {
    const repo = repoOf(request.params);
    const stored = deps.db.read.getRepoPolicy(repo);
    if (stored === null) return { repo, require_ticket: repo.split('/')[0] === 'solarsquare', test_argv: null, updated_at: null };
    return toApiRepoPolicy(stored);
  });
  app.put('/v1/repo-policies/:owner/:repo', async (request) => {
    const body = parseWith(putPolicySchema, request.body);
    const repo = repoOf(request.params);
    const row: RepoPolicy = { repo, require_ticket: body.require_ticket, test_argv: body.test_argv, updated_at: deps.clock.now() };
    deps.db.tx((t) => { t.upsertRepoPolicy(row); });
    return toApiRepoPolicy(row);
  });
}
