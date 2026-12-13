import type { RunRequest } from '@orch/core/ports';
import { ENV_OVERRIDE_PATTERN, PROMPT_MAX_BYTES } from '../constants';

/**
 * Checks a run request before any process is started.
 * Env keys are checked first (first offending key in insertion order), then the
 * UTF-8 byte size of prompt plus system. Returns null when the request is acceptable.
 */
export function validateRunRequest(
  req: Pick<RunRequest, 'env' | 'prompt' | 'system'>,
): { code: 'bad_env' | 'prompt_too_large'; message: string } | null {
  for (const key of Object.keys(req.env)) {
    if (!ENV_OVERRIDE_PATTERN.test(key)) {
      return { code: 'bad_env', message: 'bad_env: ' + key };
    }
  }

  const encoder = new TextEncoder();
  const bytes = encoder.encode(req.prompt).length + encoder.encode(req.system).length;
  if (bytes > PROMPT_MAX_BYTES) {
    return { code: 'prompt_too_large', message: 'prompt_too_large: ' + bytes + ' bytes, maximum ' + PROMPT_MAX_BYTES };
  }

  return null;
}
