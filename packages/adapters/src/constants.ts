// Numeric limits, timeouts and patterns of the adapters package.
// Values are binding per docs/foundation/adapter-spec.md section 1.

/** SIGTERM to SIGKILL delay. */
export const KILL_GRACE_MS = 10000;

/** How often the deadline is compared with the clock. */
export const TIMEOUT_POLL_MS = 1000;

/** Maximum raw stdout kept in the raw capture file (8 MiB). */
export const RAW_CAP_BYTES = 8388608;

/** Longest stdout line that is parsed (1 MiB). */
export const LINE_MAX_BYTES = 1048576;

/** stderr tail kept. */
export const STDERR_TAIL_BYTES = 16384;

/** stderr lines emitted as events per session. */
export const STDERR_EVENT_MAX = 200;

/** Characters per stderr event. */
export const STDERR_LINE_MAX = 2000;

/** Characters of previews and messages. */
export const PREVIEW_MAX = 500;

/** Characters of `result_text`. */
export const RESULT_TEXT_MAX = 2000;

/** Characters of the kept final text. */
export const FINAL_TEXT_MAX = 1048576;

/** Largest prompt plus system text in bytes. */
export const PROMPT_MAX_BYTES = 200000;

/** Probe session timeout. */
export const PROBE_TIMEOUT_MS = 60000;

/** `claude --version` timeout. */
export const VERSION_TIMEOUT_MS = 10000;

/** Five hours in milliseconds. */
export const FIVE_HOURS_MS = 18000000;

/** The fake adapter's pid is this plus a counter. */
export const FAKE_PID_BASE = 1000000;

/** Environment keys a request may set. */
export const ENV_OVERRIDE_PATTERN = /^(ORCH_[A-Z0-9_]+|TZ|LANG|LC_ALL)$/;
