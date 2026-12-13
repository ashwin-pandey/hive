# Auth, request rules, idempotency, pagination, ETag

Applies to every route of `apps/api`. Order of checks for every request: (1) Host, (2) Origin, (3) token (except `GET /v1/health` and `GET /` with `t`), (4) body size, (5) JSON parse and schema validation, (6) business rules. The first failure answers.

## 1. Token

- At process start generate `token = crypto.randomBytes(32).toString('base64url')` (always 43 characters, alphabet `A-Za-z0-9_-`). One token per process, held in memory only. It is never written to disk and never logged except inside the launch URL below. Restarting the service invalidates old cookies.
- After the HTTP server is listening, print exactly one stdout line: `Orchestrator ready: http://127.0.0.1:<port>/?t=<token>` where `<port>` is the actual listening port (`server.port`, default 8787). Bind address is `server.bind` (default `127.0.0.1`).

## 2. `GET /` (operationId `launch`)

| Case | Response |
| --- | --- |
| `t` present and equals token | 302, `Location: /`, `Set-Cookie: orch_token=<token>; HttpOnly; SameSite=Strict; Path=/`, `Cache-Control: no-store`. No `Secure`, no `Domain`, no `Max-Age`/`Expires` (session cookie). Empty body. |
| `t` present and wrong | 401 (see below). The cookie is not set or changed. |
| `t` absent, valid cookie or `X-Orch-Token` | 200 `text/html`: the console `index.html` (also served for every non-`/v1` GET path the console routes use: `/runs`, `/runs/<id>`, `/runs/<id>/plan`, `/settings/accounts`, each requiring a valid cookie, else 401) |
| `t` absent, no valid credential | 401 |

401 body: when the request `Accept` contains `text/html`, a static HTML page whose `<h1>` is `Launch link needed` and whose text says `Open the launch URL printed by the orchestrator service in your terminal.` (`Content-Type: text/html; charset=utf-8`). Otherwise `application/problem+json` code `unauthorized`. Static assets under `/assets/*` need the cookie as well.

## 3. Credential acceptance

- A request is authenticated if cookie `orch_token` OR header `X-Orch-Token` equals the token. If both are present and either one matches, accept.
- Comparison is constant time: `crypto.timingSafeEqual(sha256(candidate), sha256(token))` where `sha256` returns a 32-byte Buffer (equal length by construction). Never use `===`.
- Missing or wrong on an API route: 401, code `unauthorized`, `WWW-Authenticate` is NOT sent (no browser prompt).
- Exempt: `GET /v1/health` (still subject to Host and Origin).

## 4. Host and Origin

- `Host` (case-insensitive, exact string match including port) must be `127.0.0.1:<port>` or `localhost:<port>`. Anything else, including a missing Host, `[::1]:<port>` and a bare `127.0.0.1`, answers 403 `forbidden_origin` (defends against DNS rebinding). Applies to every route including `/` and `/v1/health`.
- If an `Origin` header is present it must equal `http://<Host header value>` exactly (so `http://127.0.0.1:8787` when Host is `127.0.0.1:8787`). `Origin: null`, another port, `https://...`, or a different host name answer 403 `forbidden_origin`. If `Origin` is absent the request is allowed (scripts with `X-Orch-Token`, same-origin GETs).
- Applies to SSE (`/v1/events/stream`) identically.

## 5. CORS and headers

- The service never sends any `Access-Control-*` header and has no `OPTIONS` handler (an `OPTIONS` request gets 404 `not_found`). Cross-origin pages therefore cannot read responses.
- Every `/v1` response carries `Cache-Control: no-store` (except SSE, see `sse-spec.md`) and `X-Content-Type-Options: nosniff`.

## 6. Body size and content type

- Maximum request body 1 MiB (1048576 bytes); Fastify `bodyLimit: 1048576`. Larger: 413 `payload_too_large` (check `Content-Length` first; also enforced while streaming).
- JSON bodies must have `Content-Type: application/json`; unparseable JSON or wrong content type is 422 `validation_failed` (field `body`).
- Unknown properties in request bodies are rejected with 422 `validation_failed` (schemas use `additionalProperties: false`).

## 7. Idempotency (`POST /v1/runs` only)

- Header `Idempotency-Key` is required: 16 to 64 characters from `A-Za-z0-9_-` (a UUID with hyphens is valid). Missing or malformed: 422 `validation_failed`, field `Idempotency-Key`.
- `request_hash` = lowercase hex sha256 of the canonical JSON (section 9) of the parsed request body.
- Lookup in table `idempotency` by `key`. A row older than 24 h (`retention.idempotency_hours`) counts as absent and is deleted; a purge of rows older than 24 h also runs hourly.
  - Absent: process the request. On success (status 201), insert `{key, request_hash, run_id, response_status, response_body (the exact JSON text sent), created_at}` in the SAME SQLite transaction that created the run. Failed requests (4xx, 5xx) store nothing, so the same key may be retried.
  - Present, same `request_hash`: return the stored `response_status` and `response_body` byte for byte with extra header `Idempotent-Replay: true` (and the `Location` header). No new run is created, no event is written.
  - Present, different `request_hash`: 422 `idempotency_mismatch`.
- Two simultaneous requests with the same key are serialized by an in-process mutex keyed on `key`; the second then replays. If the first is still running after 10 s, the second gets 409 `idempotency_in_progress`.
- Check order inside `createRun` after validation: idempotency lookup, `gh auth status` (503 `gh_not_authenticated`), active-run cap (429 `cap_reached`: `config.limits.max_active_runs` (default 5) runs in states planning, awaiting_approval, running, paused, finishing), repo policy ticket (422 `ticket_required`), role coverage (422 `profile_missing_role`).

## 6c. Problem body

Every error is `application/problem+json`: `{type:"https://orch.local/errors/<code>", title, status, code, detail, retryable, request_id, ...extras}` with `title`, `status`, `retryable` taken from `errors.json`, `request_id` a fresh `crypto.randomUUID()` also sent as response header `X-Request-Id` on every response. `detail` is a human sentence and never contains a stack trace, token or file contents.

## 8. Pagination

List endpoints return `{items, total, limit, offset}`. Query `limit` integer 1..200 default 50; `offset` integer >= 0 default 0. A `limit` above 200 or below 1 is 422 `validation_failed` (never clamped). `total` is the row count matching the filters ignoring limit/offset. Orders: runs `created_at DESC, id DESC`; tasks `n ASC`; sessions `started_at DESC, id DESC`; check results and findings `id ASC`; memory notes `seq ASC`; accounts `created_at ASC, id ASC`; profiles `created_at ASC, id ASC`. `GET /v1/events` is not paginated by offset: it uses `after` and `limit` (1..500, default 100) and returns `{items, newest_id}`.

## 9. Canonical JSON and the plan ETag

- Canonical JSON: recursively sort object keys ascending by UTF-16 code unit order, keep array order, no whitespace, strings and numbers serialized with `JSON.stringify`.
- `ETag` of a plan = `"` + lowercase hex sha256 of the canonical JSON (UTF-8) of `plan.body` + `"` (strong validator, always quoted, 64 hex characters inside the quotes). The version number is not part of the hash.
- Test vectors: body `{"tasks":[]}` gives `"b8cce95f94bb3842447a35cad31d68789df636e11353ab4a75179d86761d804c"`; value `{"b":[true,null,"x"],"a":1}` has canonical form `{"a":1,"b":[true,null,"x"]}` and hash `eca8cfb31ab74533e1eb2f4c74d2d55dfe3c79ac704787e54be8647ea7777eb1`.
- `GET /v1/runs/{runId}/plan` sets `ETag` (and `etag` in the JSON). `PUT` and `POST .../approve` require `If-Match`; the value must equal the ETag of the LATEST plan version exactly (string compare; `*` and weak `W/` forms are not accepted); a mismatch is 412 `precondition_failed` with `current_etag`; a missing header is 422 `validation_failed` (field `If-Match`).
- `PUT` rules: run state must be `awaiting_approval` (else 409 `conflict_state`); the body is validated against `plan.schema.json` plus the semantic checks (else 422 `plan_invalid` with `fields`); if the new body's hash equals the current one the response is 200 with the unchanged plan and no event; otherwise insert plan version `version+1` and an event `plan.saved`, respond 200 with the new `PlanDetail` and the new `ETag`.
- `POST .../approve` on a run not in `awaiting_approval`, or whose latest plan has `approved_at` set, is 409 `run_not_approvable`.

## 10. Timestamps

The database stores epoch milliseconds. Every API object serializes timestamp fields as ISO 8601 UTC with milliseconds and `Z` (`new Date(ms).toISOString()`). The one exception: payloads inside events are passed through verbatim, so payload fields `resets_at` and `wait_until` are epoch milliseconds (integers). The envelope `ts` is ISO.
