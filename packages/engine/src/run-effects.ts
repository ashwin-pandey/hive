import type { EffectFn, EffectCtx } from './effect-types';

export type EffectRegistry = Record<string, EffectFn>;

/**
 * Runs the named effects in order. A name may carry a suffix after its first `:`
 * (`set_needs_reason:attempts_exhausted`); the suffix is exposed as `ec.suffix` (null when absent).
 */
export function runEffects(names: string[], ec: EffectCtx, registry: EffectRegistry): void {
  for (const name of names) {
    const colon = name.indexOf(':');
    const base = colon === -1 ? name : name.slice(0, colon);
    const suffix = colon === -1 ? null : name.slice(colon + 1);
    ec.suffix = suffix;
    const fn = Object.prototype.hasOwnProperty.call(registry, base) ? registry[base] : undefined;
    if (!fn) throw new Error('unknown effect ' + base);
    fn(ec);
  }
}
