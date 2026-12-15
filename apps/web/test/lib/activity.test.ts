import { describe, expect, it } from 'vitest';
import { elapsedText, feedFromLogTail } from '../../src/lib/activity';

const line = (event: Record<string, unknown>, ts = 1) => JSON.stringify({ ts, event });

describe('feedFromLogTail', () => {
  it('turns events into readable lines and drops quiet ones', () => {
    const tail = [
      line({ type: 'init', model: 'claude-sonnet-5-5' }),
      line({ type: 'text', text: 'Reading   the repo\nstructure' }),
      line({ type: 'tool_use', name: 'Read', input_preview: 'src/index.ts' }),
      line({ type: 'tool_result', is_error: false, content_preview: 'ok' }),
      line({ type: 'usage', input_tokens: 1 }),
      line({ type: 'permission_denied', tool_name: 'Bash' }),
      line({ type: 'result', is_error: false, subtype: 'success', result_text: 'x' }),
      'not json',
    ].join('\n');
    expect(feedFromLogTail(tail).map((l) => l.text)).toEqual([
      'Started on claude-sonnet-5-5',
      'Reading the repo structure',
      'Using Read: src/index.ts',
      'Blocked Bash: not allowed by the permission preset',
      'Finished',
    ]);
  });
  it('shows failures: a failed tool, a failed result and a spawn error', () => {
    const feed = feedFromLogTail([
      line({ type: 'tool_result', is_error: true, content_preview: 'boom' }),
      line({ type: 'result', is_error: true, subtype: 'x', result_text: 'Not logged in' }),
      line({ type: 'spawn_error', message: 'spawn claude ENOENT' }),
    ].join('\n'));
    expect(feed.map((l) => l.tone)).toEqual(['bad', 'bad', 'bad']);
    expect(feed[1]!.text).toBe('Failed: Not logged in');
  });
});

describe('elapsedText', () => {
  it('formats seconds, minutes and hours; running sessions use now', () => {
    const t0 = '2026-12-14T10:00:00.000Z';
    expect(elapsedText(t0, '2026-12-14T10:00:42.000Z', 0)).toBe('42s');
    expect(elapsedText(t0, null, Date.parse('2026-12-14T10:03:05.000Z'))).toBe('3m 5s');
    expect(elapsedText(t0, '2026-12-14T11:20:00.000Z', 0)).toBe('1h 20m');
  });
});
