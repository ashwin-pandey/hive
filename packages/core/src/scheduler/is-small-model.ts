const SMALL = /haiku|(^|[-_ ])(mini|nano|flash|lite|small|low)([-_ ]|$)/i;

/** Small models lose track in long tasks and reach for shell commands the preset blocks. Decides the planner's task size and who retries a failed task. */
export function isSmallModel(model: string): boolean {
  return SMALL.test(model);
}
