import type { Clock, LogFields, Logger } from '@orch/core/ports';

type Level = 'debug' | 'info' | 'warn' | 'error';

const RANK: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };

// A string value is quoted (as JSON) when it is empty or contains whitespace (space, newline, tab, ...), a double quote or `=`.
const NEEDS_QUOTES = /[\s"=]/;

function formatValue(value: string | number | boolean | null): string {
  if (typeof value !== 'string') return String(value);
  if (value === '' || NEEDS_QUOTES.test(value)) return JSON.stringify(value);
  return value;
}

export function createLogfmtLogger(o: { clock: Clock; level: Level; write(line: string): void }): Logger {
  const threshold = RANK[o.level];

  function emit(level: Level, msg: string, fields?: LogFields): void {
    if (RANK[level] < threshold) return;
    const parts = [new Date(o.clock.now()).toISOString(), level.toUpperCase(), msg];
    if (fields) {
      for (const [key, value] of Object.entries(fields)) {
        parts.push(`${key}=${formatValue(value)}`);
      }
    }
    o.write(parts.join(' '));
  }

  return {
    debug: (msg, fields) => emit('debug', msg, fields),
    info: (msg, fields) => emit('info', msg, fields),
    warn: (msg, fields) => emit('warn', msg, fields),
    error: (msg, fields) => emit('error', msg, fields),
  };
}
