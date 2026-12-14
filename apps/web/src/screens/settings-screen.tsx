import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import type { PlannerPrompt } from '../api/types';
import { ErrorBlock } from '../components/error-block';
import { LoadingBlock } from '../components/loading-block';

function saveError(e: unknown): string {
  if (e instanceof ApiError) {
    const field = e.problem.fields?.[0]?.message;
    if (field !== undefined) return field;
  }
  return errorMessage(e);
}

/** Settings: the planner prompt, editable. A saved edit applies from the next planner session. */
export function SettingsScreen(): ReactElement {
  const api = useApi();
  const [prompt, setPrompt] = useState<PlannerPrompt | null>(null);
  const [draft, setDraft] = useState('');
  const [loadFailed, setLoadFailed] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.getPlannerPrompt().then(
      (p) => {
        if (!alive) return;
        setPrompt(p);
        setDraft(p.text);
      },
      (e: unknown) => {
        if (alive) setLoadFailed(e ?? new Error('Could not load the planner prompt.'));
      },
    );
    return () => {
      alive = false;
    };
  }, [api, attempt]);

  if (loadFailed !== null) {
    return (
      <ErrorBlock
        testid="settings-error"
        problem={loadFailed as Error}
        onRetry={() => {
          setLoadFailed(null);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (prompt === null) return <LoadingBlock testid="settings-loading" />;

  const dirty = draft !== prompt.text;
  const used = new Set([...draft.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)].map((m) => m[1]));

  async function run(action: () => Promise<PlannerPrompt>): Promise<void> {
    setBusy(true);
    try {
      const next = await action();
      setPrompt(next);
      setDraft(next.text);
      setError(null);
      setSaved(true);
    } catch (e) {
      setError(saveError(e));
      setSaved(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="screen-settings">
      <div className="h1row">
        <div>
          <h1>Settings</h1>
          <p className="muted">How Hive behaves. Changes apply to runs that plan after you save.</p>
        </div>
      </div>
      <section className="card stack" style={{ gap: 12 }} data-testid="planner-prompt-card">
        <div className="row wrapf">
          <h2>Planner prompt</h2>
          <span className="sp" />
          <span className="chip" data-testid="planner-prompt-state">{prompt.is_default ? 'Default' : 'Edited'}</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          The instructions the planner receives for every run. Keep the placeholders: Hive fills each one in
          before the planner starts. Keep the two marker lines <code>&lt;!-- SYSTEM --&gt;</code> and{' '}
          <code>&lt;!-- USER --&gt;</code>, and keep the output contract, or plans will not parse.
        </p>
        <div className="pf-roles" data-testid="planner-placeholders">
          {prompt.placeholders.map((name) => (
            <span key={name} className="pill" data-used={used.has(name)} style={{ opacity: used.has(name) ? 1 : 0.5 }}>
              <code className="mono">{'{{' + name + '}}'}</code>
              {used.has(name) ? '' : ' missing'}
            </span>
          ))}
        </div>
        <label htmlFor="planner-prompt" className="sr-only">Planner prompt</label>
        <textarea
          id="planner-prompt"
          data-testid="planner-prompt"
          className="m"
          spellCheck={false}
          rows={28}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setSaved(false);
          }}
          style={{ width: '100%', fontFamily: 'var(--mono, ui-monospace, monospace)', fontSize: 12.5, lineHeight: 1.5 }}
        />
        <div className="row wrapf" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-blue"
            data-testid="planner-prompt-save"
            disabled={!dirty || busy}
            onClick={() => void run(() => api.putPlannerPrompt(draft))}
          >
            Save prompt
          </button>
          <button
            type="button"
            className="btn"
            data-testid="planner-prompt-revert"
            disabled={!dirty || busy}
            onClick={() => {
              setDraft(prompt.text);
              setError(null);
            }}
          >
            Discard changes
          </button>
          <button
            type="button"
            className="btn"
            data-testid="planner-prompt-reset"
            disabled={prompt.is_default || busy}
            onClick={() => void run(() => api.resetPlannerPrompt())}
          >
            Reset to default
          </button>
          {saved ? <span data-testid="planner-prompt-saved" className="muted">Saved. The next planner session uses it.</span> : null}
        </div>
        {error !== null ? <p role="alert" data-testid="planner-prompt-error" style={{ margin: 0 }}>{error}</p> : null}
      </section>
    </div>
  );
}
