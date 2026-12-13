# Coverage: group AP (apps/api, @orch/api)

Every export and behavior of the `api` entry of COMPONENTS.md, mapped to the card that builds it. Tests: `tests/apps/api/test/**` (62 test files plus helpers in `tests/apps/api/test/helpers/`).

| Export or behavior | Card |
| --- | --- |
| Error catalogue (errors.json, 19 codes), problem+json body, ApiError | AP-100, AP-101, AP-102 |
| Problem+json error handler (ApiError, 413, 422 for bad JSON/content type, 500 without leak), Retry-After | AP-115 |
| 404 not_found for unknown routes and OPTIONS (no CORS) | AP-116 |
| JSON-only body parser, empty body allowed, 1 MiB limit (set in createApp) | AP-117, AP-161 |
| X-Request-Id, Cache-Control no-store, nosniff | AP-118 |
| Host check, Origin check (auth-spec section 4) | AP-119, AP-123 |
| Token generation (43 chars), constant-time compare | AP-120 |
| Cookie `orch_token`, header `X-Orch-Token` acceptance | AP-121, AP-123 |
| 401 JSON versus HTML page | AP-122 |
| Auth guard order Host, Origin, token (SSE included) | AP-123, AP-159 |
| `GET /` launch (302 + cookie), console pages, `/assets/*` | AP-124 |
| Canonical JSON, plan ETag, request hash | AP-103, AP-104 |
| Limit/offset pagination (1..200, 422 never clamped) | AP-105 |
| zod body validation to 422 fields; id path parameters | AP-106, AP-107 |
| ISO timestamps; run/task/session/check/finding/note/event/account/profile/plan/repo-policy views | AP-108, AP-110, AP-111, AP-112, AP-113 |
| Id generation with collision retry | AP-109 |
| `ApiDeps`, `Intervals`, `PlanGraphOps`, `Broadcaster` types | AP-114 |
| `GET /health`, `GET /github/status` | AP-127 |
| `GET /runs`, `GET /runs/{runId}` | AP-128 (helpers AP-126) |
| `POST /runs/{id}/pause|resume|cancel` via EngineApi | AP-129 (mapping AP-125) |
| `POST /runs` (Idempotency-Key, replay, mismatch, in-progress mutex, gh check, cap, ticket, role coverage, same-tx insert, kick) | AP-130, AP-131, AP-132, AP-133 |
| `GET /runs/{id}/plan` (ETag, versions) | AP-137, AP-138 |
| `PUT /runs/{id}/plan` (If-Match, 409/412/422 plan_invalid, plan.saved) | AP-134, AP-135, AP-136, AP-139 |
| `POST plan/revise`, `POST plan/approve` (run_not_approvable, profile_missing_role) | AP-140 |
| `GET /runs/{id}/tasks`, `GET /tasks/{id}` | AP-141, AP-142 |
| `POST /tasks/{id}/retry|skip` (409, budget_exhausted) | AP-143 |
| `GET /tasks/{id}/checks|findings` | AP-144 |
| `GET /runs/{id}/sessions`, `GET /sessions/{id}` (log tail) | AP-145 |
| `GET /runs/{id}/memory` (last memory_last_n) | AP-146 |
| `GET /events` (after, run_id, limit 1..500, newest_id) | AP-147 |
| `GET/POST /accounts`, `PATCH/DELETE /accounts/{id}` | AP-148, AP-149 |
| `GET/POST /accounts/{id}/profiles`, `PATCH/DELETE /profiles/{id}` (disallowed_model) | AP-150, AP-151 |
| `GET/PUT /settings` (disallowed_model, setting.changed) | AP-152 |
| `GET/PUT /repo-policies/{owner}/{repo}` | AP-153 |
| SSE frames, cursor (Last-Event-ID wins), broadcaster | AP-154, AP-155, AP-156 |
| Broadcast only after commit (`afterCommit`) | AP-157 |
| SSE connection logic: replay bound 5000, handoff, heartbeat 15 s, backpressure 1000, cleanup, `: bye` | AP-158 |
| `GET /events/stream` route, 429 cap, headers, disconnect cleanup | AP-159 |
| Hourly idempotency purge | AP-160 |
| Fastify app factory (`createApp`) | AP-161 |
| Startup line `Orchestrator ready: http://127.0.0.1:<port>/?t=<token>`, graceful stop | AP-162 |

## Not covered
- OpenAPI YAML serving (00-v1-decisions A): no endpoint exists in openapi.json; see FIX-REQUESTS.md.
- SSE happy path on a real socket (headers, frames over HTTP, disconnect via `close` event): needs a socket; verified by integration cards (IN). Logic is covered by AP-158.
- `plan_invalid` check "unsafe check" / repo-file path checks: done by the engine at approval (AP-140 maps its `plan_invalid`).
- Wiring of the real core graph functions into `ApiDeps.graph`, of `wrapDbWithBroadcast` into the engine, and of `startServer` into a process entry: integration cards.
