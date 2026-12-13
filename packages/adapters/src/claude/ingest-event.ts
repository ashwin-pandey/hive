import type { SessionEvent } from '@orch/core/ports';
import type { SummaryAccumulator } from './new-summary';
import { FINAL_TEXT_MAX } from '../constants';
import { rateStatusRank } from './rate-status-rank';

/** Folds one normalized SessionEvent into the summary. Never throws. */
export function ingestEvent(sum: SummaryAccumulator, ev: SessionEvent): void {
  switch (ev.type) {
    case 'init':
      sum.provider_session_id = ev.provider_session_id;
      sum.model = ev.model;
      break;
    case 'text':
      sum.final_text = ev.text.slice(0, FINAL_TEXT_MAX);
      break;
    case 'permission_denied':
      addDenial(sum, ev.tool_name, ev.tool_use_id);
      break;
    case 'rate_limit': {
      sum.latest_rate = ev;
      if (sum.worst_rate_status === null || rateStatusRank(ev.status) > rateStatusRank(sum.worst_rate_status)) {
        sum.worst_rate_status = ev.status;
      }
      const contributions: number[] = [];
      for (const w of [ev.five_hour, ev.seven_day]) {
        if (w !== null && w.status === 'rejected' && w.resets_at !== null) contributions.push(w.resets_at);
      }
      if (contributions.length === 0 && ev.status === 'rejected' && ev.resets_at !== null) {
        contributions.push(ev.resets_at);
      }
      for (const r of contributions) {
        if (sum.rejected_resets_at === null || r > sum.rejected_resets_at) sum.rejected_resets_at = r;
      }
      break;
    }
    case 'usage':
      sum.usage = ev;
      break;
    case 'result':
      sum.result = ev;
      for (const d of ev.permission_denials) addDenial(sum, d.tool_name, d.tool_use_id);
      break;
    default:
      break;
  }
}

function addDenial(sum: SummaryAccumulator, tool_name: string, tool_use_id: string): void {
  if (!sum.denials.some((d) => d.tool_use_id === tool_use_id)) {
    sum.denials.push({ tool_name, tool_use_id });
  }
}
