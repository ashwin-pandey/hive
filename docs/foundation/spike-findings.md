# Spike findings (Claude Code 2.1.346, subscription login, model claude-haiku-5-5)

Fixtures in `foundation/fixtures/claude/`. They contain this machine's paths and session ids: sanitize (card S-004) before committing to any repo.

| Fixture | Scenario | Key facts |
| --- | --- | --- |
| `ok.stream.jsonl` | One-word reply, stream-json | Event sequence: `system/hook_started`, `system/hook_response`, `system/init`, `assistant`, `rate_limit_event`, `result/success`. |
| `ok.result.json` | Same, `--output-format json` | Single object with `type: result`, `subtype`, `is_error`, `result`, `num_turns`, `usage`, `modelUsage`, `total_cost_usd`, `session_id`, `permission_denials`, `stop_reason`, `duration_ms`. |
| `permission-denied.stream.jsonl` | Bash denied under `dontAsk` | Contains `system/permission_denied` (`tool_name`, `tool_use_id`, `decision_reason_type: "mode"`, `message`), a user `tool_result` with the denial text, and `result.permission_denials` length 1. `is_error` is false; the model explains the denial in its reply. |
| `max-turns.stream.jsonl` | `--max-turns 1` with tool use | `result.subtype: "error_max_turns"`, `is_error: true`, `stop_reason: "tool_use"`, empty `result`. |
| `bad-model.stream.jsonl` | Unknown model id | `result.subtype: "success"` but `is_error: true`, `result` text "There's an issue with the selected model (...)", `modelUsage` empty. stderr has `[claude-code:unrecognized_model]`. |

## Shapes the parsers must handle

`rate_limit_event` (one per session in these runs):
```json
{"type":"rate_limit_event","rate_limit_info":{"status":"allowed_warning","resetsAt":1797454800,"rateLimitType":"seven_day","utilization":0.79,"surpassedThreshold":0.75,"overageStatus":"rejected","isUsingOverage":false,"unifiedWindows":{"five_hour":{"utilization":0.39,"resetsAt":1797124200,"status":"allowed"},"seven_day":{"utilization":0.79,"resetsAt":1797454800,"status":"allowed_warning","surpassedThreshold":0.75}}},"session_id":"..."}
```
`resetsAt` is epoch seconds. `status` values seen: `allowed`, `allowed_warning`. A `rejected` status is expected at the limit but was not recorded.

`result.usage`: `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`, plus detail objects. `result.modelUsage` is keyed by the model that ran (`claude-haiku-5-5`) with `inputTokens`, `outputTokens`, `cacheReadInputTokens`, `cacheCreationInputTokens`, `costUSD`, `contextWindow`.

`system/init`: `model`, `session_id`, `permissionMode`, `tools`, `plugins`, `cwd`, `claude_code_version`.

## Process facts

- Start with stdin closed, or the CLI waits 3 s ("no stdin data received") and warns on stderr.
- Hooks and plugins from the user's config still load under every `--setting-sources`/`--settings` variant tested; only a separate `CLAUDE_CONFIG_DIR` with its own login avoids them.
- A one-word headless reply costs about 25k prompt tokens when the user's plugin loads, mostly cache reads.
- Timestamps in `written_at` are ISO strings; `resetsAt` is epoch seconds.
- Exit code: the pilot runs exited 0 on `success` results; error results were not checked for exit code (spike S-005 records it).
