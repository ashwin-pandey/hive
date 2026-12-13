import type { Tone } from './tone';

/** Usage bar colour for a utilization fraction in 0..1. Boundaries belong to the higher tone. */
export function usageTone(utilization: number): Tone {
  if (utilization < 0.7) return 'leaf';
  if (utilization < 0.9) return 'sun';
  return 'rust';
}
