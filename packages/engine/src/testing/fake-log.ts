import type { Logger, LogFields } from '@orch/core/ports';

export interface LogLine {
  level: 'debug' | 'info' | 'warn' | 'error';
  msg: string;
  fields: LogFields;
}

export interface FakeLog extends Logger {
  lines: LogLine[];
  find(msg: string): LogLine[];
}

/** Recording logger: every call appends one line; `find` returns the lines with an exact message match, in order. */
export function createFakeLog(): FakeLog {
  const lines: LogLine[] = [];
  const record = (level: LogLine['level']) => (msg: string, fields?: LogFields): void => {
    lines.push({ level, msg, fields: fields ?? {} });
  };
  return {
    lines,
    debug: record('debug'),
    info: record('info'),
    warn: record('warn'),
    error: record('error'),
    find(msg: string): LogLine[] {
      return lines.filter((l) => l.msg === msg);
    },
  };
}
