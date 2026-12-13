import { useRef, useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { useApi } from '../api/use-api';
import { errorMessage, isApiError } from '../api/api-error';
import type { Account, CreateRunRequest, GithubStatus, Profile, Run } from '../api/types';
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
  onCreated: (run: Run) => void;
  newKey?: () => string;
}): ReactElement {
  const { accounts, github, onCreated } = props;
  const newKey = props.newKey ?? defaultNewKey;
  const api = useApi();

  const [repo, setRepo] = useState('');
  const [base, setBase] = useState('main');
  const [goal, setGoal] = useState('');
  const [ticket, setTicket] = useState('');
  const [ticketRequired, setTicketRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One key per logical create: reused across failed attempts, replaced after success.
  const keyRef = useRef<string | null>(null);
  if (keyRef.current === null) keyRef.current = newKey();
  const ticketRef = useRef<HTMLInputElement>(null);

  const noAccount = !accounts.some((a) => a.state === 'connected');
  const ghBad = github !== null && !github.ok;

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
    <form data-testid="start-run-form" className="card stack" onSubmit={(e) => void onSubmit(e)}>
      <div className="stack">
        <label htmlFor="start-run-repo">Repository (owner/name)</label>
        <input
          id="start-run-repo"
          data-testid="start-run-repo"
          type="text"
          value={repo}
          pattern={REPO_PATTERN}
          required
          onChange={(e) => setRepo(e.target.value)}
          onBlur={() => void lookupPolicy()}
        />
      </div>
      <div className="stack">
        <label htmlFor="start-run-base">Base branch</label>
        <input
          id="start-run-base"
          data-testid="start-run-base"
          type="text"
          value={base}
          onChange={(e) => setBase(e.target.value)}
        />
      </div>
      <div className="stack">
        <label htmlFor="start-run-goal">Goal</label>
        <textarea
          id="start-run-goal"
          data-testid="start-run-goal"
          value={goal}
          required
          onChange={(e) => setGoal(e.target.value)}
        />
      </div>
      <div className="stack">
        <label htmlFor="start-run-ticket">Ticket</label>
        <input
          id="start-run-ticket"
          data-testid="start-run-ticket"
          ref={ticketRef}
          type="text"
          value={ticket}
          required={ticketRequired}
          onChange={(e) => setTicket(e.target.value)}
        />
        {ticketRequired ? (
          <p data-testid="start-run-ticket-required">A ticket is required for this repository</p>
        ) : null}
      </div>
      {error !== null ? (
        <p role="alert" data-testid="start-run-error">
          {error}
        </p>
      ) : null}
      {noAccount ? (
        <p data-testid="start-run-disabled-hint">
          Add an account first <Link to="/settings/accounts" data-testid="start-run-add-account">Add an account</Link>
        </p>
      ) : ghBad ? (
        <p data-testid="start-run-disabled-hint">GitHub is not signed in</p>
      ) : null}
      <button
        type="submit"
        className="btn btn-primary"
        data-testid="start-run-submit"
        disabled={noAccount || ghBad || submitting}
      >
        Start run
      </button>
    </form>
  );
}
