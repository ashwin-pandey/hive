import type { Account, Provider } from '../api/types';

export interface ProviderInfo {
  /** Label on the provider pill in the Connect drawer. */
  pill: string;
  /** Second line of an account card. */
  method: string;
  /** Heading of the setup steps. */
  heading: string;
  /** Executable used when the account has no custom command. null: the provider runs no CLI. */
  defaultCommand: string | null;
  /** Name shown on the command field, for example "Claude command". */
  commandLabel: string;
  /** Environment variable that points the CLI at the account's own login folder. */
  loginEnv: string | null;
  /** Arguments after the command that start the sign-in. */
  loginArgs: string;
  steps: string[];
  /** true: models are the fixed Claude aliases (a select). false: model ids typed or picked from suggestions. */
  fixedModels: boolean;
  modelSuggestions: string[];
  modelHint: string;
}

export const PROVIDER_ORDER: Provider[] = ['claude_code', 'antigravity', 'codex', 'fake'];

export const PROVIDERS: Record<Provider, ProviderInfo> = {
  claude_code: {
    pill: 'Claude',
    method: 'CLI login · Claude Code',
    heading: 'CLI login with your subscription',
    defaultCommand: 'claude',
    commandLabel: 'Claude command',
    loginEnv: 'CLAUDE_CONFIG_DIR',
    loginArgs: '',
    steps: [
      'Name the profile and press Add account. Hive creates a folder for this account.',
      'In a terminal run the login command shown afterwards: CLAUDE_CONFIG_DIR=<folder> claude, and sign in once.',
      'Add a model profile on the account card and pick its roles.',
    ],
    fixedModels: true,
    modelSuggestions: ['sonnet', 'haiku', 'opus'],
    modelHint: '',
  },
  antigravity: {
    pill: 'Gemini (Antigravity)',
    method: 'CLI login · Antigravity (Gemini)',
    heading: 'Antigravity CLI login with your Google account',
    defaultCommand: 'agy',
    commandLabel: 'Antigravity command',
    loginEnv: 'HOME',
    loginArgs: ' login',
    steps: [
      'Name the profile and press Add account. Hive creates a folder that becomes this account\'s home for Antigravity.',
      'In a terminal run the login command shown afterwards: HOME=<folder> agy login, and sign in with Google once.',
      'Add a model profile and type a model id from `agy models`, for example gemini-4-carbon-high.',
      'Sessions run with a policy hook that enforces the same allow and deny lists as Claude.',
    ],
    fixedModels: false,
    modelSuggestions: ['gemini-4-carbon-high', 'gemini-4-carbon-medium', 'gemini-4-carbon-low', 'gemini-4-neon-high', 'gemini-4-hydrogen-high', 'claude-sonnet-5-5-medium'],
    modelHint: 'Run `agy models` to list the ids your plan allows.',
  },
  codex: {
    pill: 'ChatGPT (Codex)',
    method: 'CLI login · Codex (ChatGPT)',
    heading: 'Codex CLI login with your ChatGPT account',
    defaultCommand: 'codex',
    commandLabel: 'Codex command',
    loginEnv: 'CODEX_HOME',
    loginArgs: ' login',
    steps: [
      'Name the profile and press Add account. Hive creates a folder for this account\'s Codex login.',
      'In a terminal run the login command shown afterwards: CODEX_HOME=<folder> codex login, and sign in with ChatGPT once.',
      'Add a model profile and type a model id, for example gpt-5-codex.',
      'Sessions run in the Codex sandbox: writes only inside the task folder, no network, and denied commands such as git push are forbidden.',
    ],
    fixedModels: false,
    modelSuggestions: ['gpt-5-codex', 'gpt-5'],
    modelHint: 'Use a model id your ChatGPT plan includes.',
  },
  fake: {
    pill: 'Fake (testing)',
    method: 'Scripted fake adapter',
    heading: 'Scripted fake adapter',
    defaultCommand: null,
    commandLabel: 'Command',
    loginEnv: null,
    loginArgs: '',
    steps: ['A scripted test account that never calls a real model.', 'Use it to try the console without spending usage.'],
    fixedModels: true,
    modelSuggestions: ['sonnet', 'haiku', 'opus'],
    modelHint: '',
  },
};

/** The command to type in a terminal to sign this account in, for example `CODEX_HOME=/x codex login`. null for the fake provider. */
export function loginCommand(account: Pick<Account, 'provider' | 'config_dir' | 'command'>): string | null {
  const info = PROVIDERS[account.provider];
  if (info.loginEnv === null || info.defaultCommand === null) return null;
  return `${info.loginEnv}=${account.config_dir} ${account.command ?? info.defaultCommand}${info.loginArgs}`;
}
