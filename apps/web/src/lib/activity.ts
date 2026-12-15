import type { Session } from '../api/types';

export interface FeedLine { ts: number; tone: 'info' | 'work' | 'good' | 'bad'; text: string }

const MAX = 240;
const clip = (s: string): string => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > MAX ? one.slice(0, MAX - 1) + '…' : one;
};

/** One readable line per interesting event of a session log tail (JSON lines of {ts, event}). Quiet events are dropped. */
export function feedFromLogTail(tail: string): FeedLine[] {
  const out: FeedLine[] = [];
  for (const raw of tail.split('\n')) {
    if (raw.trim() === '') continue;
    let parsed: { ts?: number; event?: Record<string, unknown> };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      continue;
    }
    const e = parsed.event;
    if (e === undefined || typeof e.type !== 'string') continue;
    const ts = typeof parsed.ts === 'number' ? parsed.ts : 0;
    const str = (k: string): string => (typeof e[k] === 'string' ? (e[k] as string) : '');
    switch (e.type) {
      case 'init':
        out.push({ ts, tone: 'info', text: `Started on ${str('model') || 'the model'}` });
        break;
      case 'text':
        if (str('text').trim() !== '') out.push({ ts, tone: 'work', text: clip(str('text')) });
        break;
      case 'tool_use':
        out.push({ ts, tone: 'work', text: `Using ${str('name')}${str('input_preview') !== '' ? ': ' + clip(str('input_preview')) : ''}` });
        break;
      case 'tool_result':
        if (e.is_error === true) out.push({ ts, tone: 'bad', text: 'A tool call failed: ' + clip(str('content_preview')) });
        break;
      case 'permission_denied':
        out.push({ ts, tone: 'bad', text: `Blocked ${str('tool_name')}: not allowed by the permission preset` });
        break;
      case 'stderr':
        if (str('text').trim() !== '') out.push({ ts, tone: 'bad', text: clip(str('text')) });
        break;
      case 'spawn_error':
        out.push({ ts, tone: 'bad', text: 'Could not start: ' + clip(str('message')) });
        break;
      case 'result':
        out.push(e.is_error === true
          ? { ts, tone: 'bad', text: 'Failed: ' + clip(str('result_text') || str('subtype')) }
          : { ts, tone: 'good', text: 'Finished' });
        break;
      default:
        break;
    }
  }
  return out;
}

const ACTIVE = new Set(['starting', 'running']);
export const isActiveSession = (s: Pick<Session, 'state'>): boolean => ACTIVE.has(s.state);

export function elapsedText(startIso: string, endIso: string | null, nowMs: number): string {
  const ms = (endIso !== null ? Date.parse(endIso) : nowMs) - Date.parse(startIso);
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
