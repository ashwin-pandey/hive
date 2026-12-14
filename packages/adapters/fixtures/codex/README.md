These files are written by hand from the documented `codex exec --json` event format
(thread.started, item.started|completed, turn.completed, turn.failed, error).
The `codex` CLI was not installed when the adapter was written, so they are NOT captured from a real session.
Replace them with real captures (`codex exec --json ... > session.jsonl`) once the CLI is available,
and rerun test/codex.
