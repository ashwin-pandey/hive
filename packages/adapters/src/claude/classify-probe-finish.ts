import type { ProbeResult, RunFinish } from '@orch/core/ports';

const LOGIN_PATTERN = /not logged in|log in|login|authenticat|credential|unauthori[sz]ed|api key/i;

/** Turns the finished probe session into the ProbeResult of an account health check. Pure; never throws. */
export function classifyProbeFinish(input: {
  finish: RunFinish;
  version: string;
  spawnError: { code: string | null; message: string } | null;
}): ProbeResult {
  const { finish, version, spawnError } = input;
  const result = finish.summary.result;
  const text = result === null ? '' : result.result_text.trim();
  const stderr = finish.stderr_tail.trim();

  if (finish.cancel_reason === 'timeout') {
    return { ok: false, code: 'timeout', message: 'probe session timed out' };
  }

  if (finish.spawn_failed) {
    const code = spawnError?.code;
    return {
      ok: false,
      code: code === 'ENOENT' || code === 'EACCES' ? 'not_installed' : 'error',
      message: (spawnError?.message ?? 'spawn failed').slice(0, 200),
    };
  }

  if (result !== null && result.is_error === false && text !== '') {
    return { ok: true, version, model: finish.summary.model ?? '', rate: finish.summary.latest_rate };
  }

  if (result === null || result.is_error) {
    if ((result !== null && result.api_error_status === 401) || LOGIN_PATTERN.test(text + '\n' + stderr)) {
      return { ok: false, code: 'not_logged_in', message: (text || stderr).slice(0, 200) };
    }
  }

  return { ok: false, code: 'error', message: (text || stderr || 'probe failed').slice(0, 200) };
}
