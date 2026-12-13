import type { EffectCtx } from '../effect-types';

export function appendFormatReminder(ec: EffectCtx): void {
  ec.patch.last_failure = ec.params.format_cause ?? '';
}
