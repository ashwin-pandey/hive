import type { NeedsYouReason } from '@orch/core/enums';

export interface NeedsInput {
  previous_failure: string | null;
  exit_reason: string | null;
  question: string | null;
  denials: string[];
}

const MAX_LINE = 300;

function firstLine(text: string): string {
  return text.split('\n')[0] ?? '';
}

/** One-line `needs_you` message (engine-spec.md section 5.1), at most 300 characters. */
export function needsMessage(reason: NeedsYouReason, input: NeedsInput): string {
  let message: string;
  switch (reason) {
    case 'attempts_exhausted': {
      const last = input.previous_failure ? firstLine(input.previous_failure).slice(0, 150) : '(unknown)';
      message = `Gave up after 3 quality failures. Last failure: ${last}`;
      break;
    }
    case 'infra_exhausted':
      message = `Infrastructure failed 3 times (last: ${input.exit_reason ?? 'error'}).`;
      break;
    case 'conflicts_exhausted':
      message = 'Merge conflicts persisted after 2 resolution rounds.';
      break;
    case 'blocked': {
      const summary = input.question === null ? '' : firstLine(input.question).slice(0, 200);
      message = `Blocked: ${summary}`;
      break;
    }
    case 'needs_input': {
      const lines = (input.question ?? '').split('\n');
      const open = lines[1] ?? lines[0] ?? '';
      message = `Needs input: ${open.slice(0, 200)}`;
      break;
    }
    case 'permission_blocked': {
      const names = [...new Set(input.denials)].join(', ');
      message = `Permission denied for: ${names}.`;
      break;
    }
    default:
      message = '';
  }
  return message.slice(0, MAX_LINE);
}
