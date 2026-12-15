import type { Account, Profile } from '@orch/core/types';

const SMALL = /haiku|(^|[-_ ])(mini|nano|flash|lite|small|low)([-_ ]|$)/i;

/** Small models lose track in long tasks and reach for shell commands the preset blocks; the planner writes smaller, more explicit tasks for them. */
export function isSmallModel(model: string): boolean {
  return SMALL.test(model);
}

/** One line per active builder profile on a connected account. Pure. */
export function describeBuilders(profiles: Profile[], accounts: Account[]): string {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const lines = profiles
    .filter((p) => p.state === 'active' && p.roles.includes('builder'))
    .flatMap((p) => {
      const a = byId.get(p.account_id);
      if (a === undefined || a.state !== 'connected') return [];
      const tier = isSmallModel(p.model) ? 'a SMALL model: needs tiny, explicit tasks' : 'a capable model';
      return [`- ${p.model} on ${a.label}, up to ${p.max_parallel} at a time: ${tier}`];
    });
  return lines.length === 0 ? '(none configured)' : lines.join('\n');
}

/** The commands list for the prompt: a dash line each, or (none). */
export function describeCommands(commands: string[]): string {
  return commands.length === 0 ? '(none)' : commands.map((c) => '- ' + c).join('\n');
}
