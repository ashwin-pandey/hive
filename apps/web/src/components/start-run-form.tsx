import { useEffect, useRef, useState } from 'react';
import { Loader } from './loader';
import type { FormEvent, ReactElement } from 'react';
import { useApi } from '../api/use-api';
import { errorMessage, isApiError } from '../api/api-error';
import type { Account, CreateRunRequest, GithubStatus, Preset, Profile, Run, Settings } from '../api/types';
import { activeGithubAccount } from '../lib/github-account';
import { PRESETS } from '../lib/presets';
import { navigate } from '../router';
import { Link } from './link';

const REPO_PATTERN = '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$';
const REPO_RE = new RegExp(REPO_PATTERN);

function defaultNewKey(): string {
  return crypto.randomUUID();
}

export function StartRunForm(props: {
  accounts: Account[];
  profiles: Profile[];
  github: GithubStatus | null;
  /** Earlier runs, so a new run can build on one that is not merged yet. */
  runs?: Run[];
  /** For the commit identity line. */
  settings?: Settings | null;
  onCreated: (run: Run) => void;
  newKey?: () => string;
}): ReactElement {
  const { accounts, github, onCreated } = props;
  const runs = props.runs ?? [];
  const settings = props.settings ?? null;
  const newKey = props.newKey ?? defaultNewKey;
  const api = useApi();

  const [repo, setRepo] = useState('');
  const [base, setBase] = useState('main');
  const [goal, setGoal] = useState('');
  const [ticket, setTicket] = useState('');
  const [ticketRequired, setTicketRequired] = useState(false);
  const [preset, setPreset] = useState<Preset>('standard');
  const pickedPreset = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One key per logical create: reused across failed attempts, replaced after success.
  const keyRef = useRef<string | null>(null);
  if (keyRef.current === null) keyRef.current = newKey();
  const ticketRef = useRef<HTMLInputElement>(null);

  // Start from the default saved in Settings, unless the person already picked one here.
  useEffect(() => {
    let alive = true;
    api.getPermissions().then(
      (p) => { if (alive && !pickedPreset.current) setPreset(p.default_preset); },
      () => undefined,
    );
    return () => { alive = false; };
  }, [api]);

  const noAccount = !accounts.some((a) => a.state === 'connected');
  const ghBad = github !== null && !github.ok;
  const ghAccount = github !== null && github.ok ? activeGithubAccount(github.message) : null;
  const defaultIdentity = settings !== null && settings.git_user_name === 'orchestrator';
  // Runs of this repository that left a branch behind: a new run can start from one without waiting for its pull request to merge.
  const buildable = runs.filter(
    (r) => r.repo.toLowerCase() === repo.trim().toLowerCase() && r.run_branch !== '' && (r.state === 'done' || r.state === 'running' || r.state === 'finishing'),
  );

  async function lookupPolicy(): Promise<void> {
    if (!REPO_RE.test(repo)) return;
    const [owner, name] = repo.split('/');
    if (owner === undefined || name === undefined) return;
    try {
      const policy = await api.getRepoPolicy(owner, name);
      setTicketRequired(policy.require_ticket === true);
    } catch {
      // Policy lookup is advisory; ignore failures.
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    const trimmedTicket = ticket.trim();
    const body: CreateRunRequest = {
      repo,
      base_branch: base.trim() === '' ? 'main' : base.trim(),
      goal,
      ...(trimmedTicket !== '' ? { ticket: trimmedTicket } : {}),
      preset,
    };
    const key = keyRef.current ?? newKey();
    try {
      const run = await api.createRun(body, key);
      keyRef.current = newKey();
      setError(null);
      onCreated(run);
      navigate('/runs/' + run.id);
    } catch (e) {
      setError(errorMessage(e));
      if (isApiError(e) && e.code === 'ticket_required') ticketRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      data-testid="start-run-form"
      className="card start-form"
      style={{ marginBottom: 16 }}
      onSubmit={(e) => void onSubmit(e)}
    >
      <h2>Start a run</h2>
      <div className="fields">
        <div className="wide">
          <label htmlFor="start-run-repo">Repository (owner/name)</label>
          <input
            id="start-run-repo"
            className="m"
            data-testid="start-run-repo"
            type="text"
            value={repo}
            pattern={REPO_PATTERN}
            placeholder="owner/name"
            required
            onChange={(e) => setRepo(e.target.value)}
            onBlur={() => void lookupPolicy()}
          />
        </div>
        <div>
          <label htmlFor="start-run-base">Base branch</label>
          <input
            id="start-run-base"
            className="m"
            data-testid="start-run-base"
            type="text"
            value={base}
            onChange={(e) => setBase(e.target.value)}
          />
        </div>
        {buildable.length > 0 ? (
          <div className="wide">
            <label htmlFor="start-run-from-run">Build on an earlier run</label>
            <select
              id="start-run-from-run"
              data-testid="start-run-from-run"
              value={buildable.find((r) => r.run_branch === base.trim())?.id ?? ''}
              onChange={(e) => {
                const chosen = buildable.find((r) => r.id === e.target.value);
                setBase(chosen !== undefined ? chosen.run_branch : 'main');
              }}
            >
              <option value="">Start from the base branch</option>
              {buildable.map((r) => (
                <option key={r.id} value={r.id}>{r.id}: {r.title ?? r.goal.slice(0, 60)} ({r.state})</option>
              ))}
            </select>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Starts the new run from that run&apos;s branch, so it sees its work before the pull request is merged. Its pull request targets that branch.
            </p>
          </div>
        ) : null}
        <div>
          <label htmlFor="start-run-ticket">Ticket</label>
          <input
            id="start-run-ticket"
            className="m"
            data-testid="start-run-ticket"
            ref={ticketRef}
            type="text"
            value={ticket}
            placeholder={ticketRequired ? 'Required' : 'Optional'}
            required={ticketRequired}
            onChange={(e) => setTicket(e.target.value)}
          />
        </div>
      </div>
      <div style={{ marginTop: 10 }}>
        <label htmlFor="start-run-preset">Permissions</label>
        <select
          id="start-run-preset"
          data-testid="start-run-preset"
          value={preset}
          onChange={(e) => { pickedPreset.current = true; setPreset(e.target.value as Preset); }}
        >
          <option value="strict">{PRESETS.strict.label}: deny anything not listed</option>
          <option value="standard">{PRESETS.standard.label}: also the project&apos;s test, lint and build scripts and lockfile installs</option>
          <option value="open" disabled>{PRESETS.open.label}: coming soon, once containers are built</option>
        </select>
      </div>
      {ticketRequired ? (
        <p className="muted" data-testid="start-run-ticket-required">A ticket is required for this repository</p>
      ) : null}
      <div>
        <label htmlFor="start-run-goal">What should be built, improved or fixed?</label>
        <textarea
          id="start-run-goal"
          data-testid="start-run-goal"
          rows={3}
          value={goal}
          required
          placeholder="Describe the goal. The planner reads the repo, writes a plan with an exit contract per task, and waits for your approval."
          onChange={(e) => setGoal(e.target.value)}
        />
      </div>
      {github !== null && github.ok ? (
        <p className="muted" style={{ fontSize: 12, margin: '8px 0' }} data-testid="start-run-identity">
          GitHub: {ghAccount !== null ? <strong>{ghAccount}</strong> : 'signed in'}
          {settings !== null ? <> · commits as <strong>{settings.git_user_name}</strong> &lt;{settings.git_user_email}&gt;</> : null}
          {defaultIdentity ? <> · <Link to="/settings/accounts" data-testid="start-run-identity-warning">default identity, change it in Settings</Link></> : null}
        </p>
      ) : null}
      {error !== null ? (
        <p role="alert" data-testid="start-run-error">
          {error}
        </p>
      ) : null}
      {noAccount ? (
        <div className="hint" data-testid="start-run-disabled-hint">
          <span className="hint-title">Add an account first</span>
          <Link to="/settings/accounts" data-testid="start-run-add-account">
            Add an account
          </Link>
          <span className="hint-text">
            An account is the Claude Code login Hive runs its agents with. Connect one to start your first run.
          </span>
        </div>
      ) : ghBad ? (
        <p className="muted" data-testid="start-run-disabled-hint">GitHub is not signed in</p>
      ) : null}
      <div className="foot-row">
        <span className="muted" style={{ fontSize: 12 }}>
          Each task gets a sub-branch and is merged back into the run branch when it passes.
        </span>
        <span className="sp" />
        <button
          type="submit"
          className="btn btn-blue"
          data-testid="start-run-submit"
          disabled={noAccount || ghBad || submitting}
        >
          <Loader active={submitting} size={20} label="Starting the run" />Start run
        </button>
      </div>
    </form>
  );
}
