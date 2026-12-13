# SSE spec: `GET /v1/events/stream`

Implemented in `apps/api` with Fastify writing to `reply.raw` (no SSE plugin). Envelope shape: `events.schema.json`. All rules below are testable; each bullet is one test.

## 1. Request

`GET /v1/events/stream?after=<int>&run_id=<RunId>` with optional header `Last-Event-ID: <int>`.

- `after`: integer >= 0. `run_id`: optional; when present only events whose `run_id` equals it are sent (global events with `run_id` null are not sent). Without `run_id` every event is sent.
- Auth is identical to every other route (see `auth-spec.md`): Host check, Origin check, then cookie `orch_token` or header `X-Orch-Token`. Failures are answered BEFORE the stream starts as a normal `application/problem+json` response: 403 `forbidden_origin`, 401 `unauthorized`. A malformed `after` or `Last-Event-ID` (not an integer >= 0) is 422 `validation_failed`. More than `config.limits.max_sse_streams` (default 20) open streams is 429 `cap_reached` with `Retry-After: 3`.
- The token is checked once, at connect. The stream is not re-authenticated.

## 2. Response

Status 200 and headers exactly: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`. Call `reply.raw.flushHeaders()` immediately. Every write is UTF-8. Line endings are `\n` only. Every frame ends with a blank line (`\n\n`).

## 3. Framing

| Frame | Bytes |
| --- | --- |
| retry hint (first bytes on every connection) | `retry: 3000\n\n` |
| event | `id: <event id>\nevent: <kind>\ndata: <single-line JSON>\n\n` |
| heartbeat | `: ping\n\n` |
| connected comment (only when no cursor, see 4) | `: connected <newest_id>\n\n` |
| stream error | `event: error\ndata: <single-line JSON>\n\n` (no `id:` line) |

- `id:` is the decimal event id. `event:` is the event `kind` (for example `task.state_changed`). `data:` is `JSON.stringify(envelope)` where the envelope is exactly the API `EventRow` (`id`, `run_id`, `task_id`, `session_id`, `ts` as ISO 8601 UTC, `kind`, `payload`). `JSON.stringify` output never contains a raw newline, so there is always exactly one `data:` line.
- Heartbeat: a timer writes `: ping\n\n` every 15000 ms for the life of the connection, whether or not events were written meanwhile. The timer starts after the first write.
- There is no `Last-Event-ID` echo and no `event: message`; every event has a kind name.

## 4. Cursor and what is sent on connect

1. Cursor resolution: if header `Last-Event-ID` is present it is the cursor (Last-Event-ID wins even when `after` is also present and even when it is smaller). Else if `after` is present it is the cursor. Else there is no cursor.
2. No cursor (first connect): no history is replayed. The server writes `retry: 3000\n\n`, then `: connected <newest_id>\n\n` where `newest_id` is the highest event id at that moment (0 when the table is empty), then only events committed afterwards.
3. With cursor `C`: write `retry: 3000\n\n`, then every event with `id > C` (filtered by `run_id` if given) in ascending id order, then live events.
4. Replay bound: let `missing` = number of events with `id > C` (all runs, ignoring the `run_id` filter). If `missing > 5000` the server sends no event, writes
   `event: error\ndata: {"code":"replay_too_large","message":"more than 5000 events missed; reload snapshots and reconnect with newest_id","newest_id":<N>}\n\n`
   and ends the response. `N` is the newest event id. `missing = 5000` is allowed.
5. If `C` is greater than the newest id (client ahead of store) nothing is replayed and the stream continues live.
6. The `data:` of a stream error validates against `events.schema.json` `$defs.stream_error`. Clients tell it apart from an `error`-kind event row by the absence of a `payload` property (a row always has `kind` and `payload`; a stream error has `code` and no `kind`).

## 5. Client handling of `replay_too_large` (required)

The browser's `EventSource` would auto-reconnect with the old `Last-Event-ID` and loop forever. The client MUST call `eventSource.close()` when it receives `event: error` whose data has `code === "replay_too_large"`, clear all state, run the snapshot load algorithm of `web-spec.md` (section 4: fetch `GET /v1/events?limit=1` for the newest id, reload every snapshot), then open a new `EventSource` with `after=<that newest id>`.

## 6. Ordering and delivery guarantees

- An event is broadcast to subscribers only after the SQLite transaction that inserted it has committed (the store exposes an `afterCommit` hook; engine code never broadcasts inside a transaction). Rolled-back transactions broadcast nothing.
- Events are delivered to a given connection in strictly increasing id order with no gaps for ids that the connection is entitled to (run filter aside) and no duplicates.
- Replay-to-live handoff: the server first subscribes to the in-process broadcaster and buffers live events, then reads replay rows up to `M` = highest id read, writes them, then writes buffered events with `id > M`, then streams live. Buffered ids `<= M` are dropped.
- No coalescing in v1: every committed event produces exactly one frame. A burst of `usage.updated` events produces that many frames.
- At-least-once on the wire after a reconnect: the client dedupes by id (`id <= lastEventId` is ignored).

## 7. Backpressure and cleanup

- If `reply.raw.write` returns false the writer waits for `drain` before the next frame. If more than 1000 frames are queued for one connection the server destroys the socket (the client reconnects with its last id).
- On `request.raw` event `close` (client disconnect) or response `error`: clear the heartbeat interval, remove the subscriber from the broadcaster, drop buffers. Test: after a client aborts, the broadcaster subscriber count returns to its previous value and no timers remain (`process._getActiveHandles` unchanged).
- On service shutdown every stream gets `: bye\n\n` and is ended.

## 8. Worked example

Client connects with `GET /v1/events/stream?after=41` and no `Last-Event-ID`. Events 42 and 43 exist; event 44 is committed 4 s later; 15 s after connect no events occurred, then a heartbeat. Bytes written (`\n` shown as a line break; the blank lines are real):

```
retry: 3000

id: 42
event: run.state_changed
data: {"id":42,"run_id":"r-4kx9m2","task_id":null,"session_id":null,"ts":"2026-12-13T09:15:30.000Z","kind":"run.state_changed","payload":{"from":"planning","to":"awaiting_approval","event":"plan_ready","pause_reason":null}}

id: 43
event: plan.saved
data: {"id":43,"run_id":"r-4kx9m2","task_id":null,"session_id":null,"ts":"2026-12-13T09:15:30.010Z","kind":"plan.saved","payload":{"plan_id":"r-4kx9m2.v1","version":1,"task_count":4}}

id: 44
event: task.wait_changed
data: {"id":44,"run_id":"r-4kx9m2","task_id":"r-4kx9m2.t2","session_id":null,"ts":"2026-12-13T09:15:34.200Z","kind":"task.wait_changed","payload":{"wait_reason":"limit","wait_until":1797120000000}}

: ping

```

Reconnect with `Last-Event-ID: 44` and `after=41` replays only events with id > 44. A connect with `after=0` while 6000 events exist produces exactly:

```
retry: 3000

event: error
data: {"code":"replay_too_large","message":"more than 5000 events missed; reload snapshots and reconnect with newest_id","newest_id":6000}

```

and then the response ends.
