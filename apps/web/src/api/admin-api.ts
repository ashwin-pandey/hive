import type { Requester } from './request';
import type { Account, CreateAccountRequest, CreateProfileRequest, EventHistory, GithubStatus, Page, PatchAccountRequest,
  PatchProfileRequest, PatchSettingsRequest, AccountModels, Permissions, PlannerPrompt, Profile, RepoPolicy, Settings } from './types';

export interface AdminApi {
  listEvents(q: { limit: number; after?: number; run_id?: string }): Promise<EventHistory>;
  getGithubStatus(): Promise<GithubStatus>;
  getSettings(): Promise<Settings>;
  putSettings(body: PatchSettingsRequest): Promise<Settings>;
  listAccounts(q: { limit: number; offset?: number }): Promise<Page<Account>>;
  createAccount(body: CreateAccountRequest): Promise<Account>;
  patchAccount(accountId: string, body: PatchAccountRequest): Promise<Account>;
  deleteAccount(accountId: string): Promise<void>;
  listProfiles(accountId: string, q: { limit: number; offset?: number }): Promise<Page<Profile>>;
  createProfile(accountId: string, body: CreateProfileRequest): Promise<Profile>;
  patchProfile(profileId: string, body: PatchProfileRequest): Promise<Profile>;
  deleteProfile(profileId: string): Promise<void>;
  getPlannerPrompt(): Promise<PlannerPrompt>;
  putPlannerPrompt(text: string): Promise<PlannerPrompt>;
  resetPlannerPrompt(): Promise<PlannerPrompt>;
  getAccountModels(accountId: string): Promise<AccountModels>;
  getPermissions(): Promise<Permissions>;
  putPermissions(body: { disabled_groups: string[]; custom: string[]; default_preset?: 'strict' | 'standard' }): Promise<Permissions>;
  resetPermissions(): Promise<Permissions>;
  getRepoPolicy(owner: string, repo: string): Promise<RepoPolicy>;
  putRepoPolicy(owner: string, repo: string, body: { require_ticket: boolean; test_argv: string[] | null }): Promise<RepoPolicy>;
}

export function createAdminApi(request: Requester): AdminApi {
  return {
    listEvents: (q) =>
      request<EventHistory>('GET', '/events', { query: { limit: q.limit, after: q.after, run_id: q.run_id } }),
    getGithubStatus: () => request<GithubStatus>('GET', '/github/status'),
    getSettings: () => request<Settings>('GET', '/settings'),
    putSettings: (body) => request<Settings>('PUT', '/settings', { body }),
    listAccounts: (q) =>
      request<Page<Account>>('GET', '/accounts', { query: { limit: q.limit, offset: q.offset } }),
    createAccount: (body) => request<Account>('POST', '/accounts', { body }),
    patchAccount: (accountId, body) => request<Account>('PATCH', `/accounts/${accountId}`, { body }),
    deleteAccount: (accountId) => request<void>('DELETE', `/accounts/${accountId}`),
    listProfiles: (accountId, q) =>
      request<Page<Profile>>('GET', `/accounts/${accountId}/profiles`, { query: { limit: q.limit, offset: q.offset } }),
    createProfile: (accountId, body) => request<Profile>('POST', `/accounts/${accountId}/profiles`, { body }),
    patchProfile: (profileId, body) => request<Profile>('PATCH', `/profiles/${profileId}`, { body }),
    deleteProfile: (profileId) => request<void>('DELETE', `/profiles/${profileId}`),
    getPlannerPrompt: () => request<PlannerPrompt>('GET', '/prompts/planner'),
    putPlannerPrompt: (text) => request<PlannerPrompt>('PUT', '/prompts/planner', { body: { text } }),
    resetPlannerPrompt: () => request<PlannerPrompt>('DELETE', '/prompts/planner'),
    getAccountModels: (accountId) => request<AccountModels>('GET', '/accounts/' + encodeURIComponent(accountId) + '/models'),
    getPermissions: () => request<Permissions>('GET', '/permissions'),
    putPermissions: (body) => request<Permissions>('PUT', '/permissions', { body }),
    resetPermissions: () => request<Permissions>('DELETE', '/permissions'),
    getRepoPolicy: (owner, repo) => request<RepoPolicy>('GET', `/repo-policies/${owner}/${repo}`),
    putRepoPolicy: (owner, repo, body) => request<RepoPolicy>('PUT', `/repo-policies/${owner}/${repo}`, { body }),
  };
}
