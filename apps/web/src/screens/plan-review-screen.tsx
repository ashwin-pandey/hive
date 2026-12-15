import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { useApi } from '../api/use-api';
import { errorMessage, isApiError } from '../api/api-error';
import type { PlanDetail, ProblemField, Run } from '../api/types';
import type { SnapshotPatch } from '../state/types';
import { useStore } from '../state/use-store';
import { useSnapshotLoad } from '../state/use-snapshot-load';
import { usePlanEditor } from '../state/use-plan-editor';
import { Loader } from '../components/loader';
import { ErrorBlock } from '../components/error-block';
import { Link } from '../components/link';
import { LoadingBlock } from '../components/loading-block';
import { PlanActions } from '../components/plan-actions';
import { PlanEditor } from '../components/plan-editor';
import { PlanHeader } from '../components/plan-header';
import { PlanOverview } from '../components/plan-overview';
import { ReviseBox } from '../components/revise-box';
import { navigate } from '../router';

interface ActionError {
  message: string;
  fields: ProblemField[];
}

export function PlanReviewScreen(props: { runId: string }): ReactElement {
  const { runId } = props;
  const { state, dispatch } = useStore();
  const api = useApi();

  const { status, error, reload } = useSnapshotLoad(async (loader): Promise<SnapshotPatch> => {
    const run = await loader.getRun(runId);
    const plan = run.state === 'planning'
      ? await loader.getPlan(runId).catch(() => null)
      : await loader.getPlan(runId);
    return { runs: { [runId]: run }, ...(plan ? { plans: { [runId]: plan } } : {}) };
  }, [runId]);

  const [older, setOlder] = useState<PlanDetail | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProblemField[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [approveError, setApproveError] = useState<ActionError | null>(null);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);

  const run: Run | undefined = state.runs[runId];
  const latest: PlanDetail | undefined = state.plans[runId];
  const editor = usePlanEditor(older ?? latest);

  const frame = (children: ReactNode): ReactElement => (
    <div data-testid="screen-plan" className="stack">
      {children}
    </div>
  );

  if (status === 'error') {
    if (isApiError(error) && error.status === 404) {
      return frame(
        <div className="card" data-testid="plan-not-found">
          Run not found. <Link to="/runs">Back to runs</Link>
        </div>,
      );
    }
    return frame(<ErrorBlock testid="plan-error" problem={error as Error} onRetry={reload} />);
  }

  if (status === 'loading' || run === undefined) {
    return frame(<LoadingBlock testid="plan-loading" text="Loading the plan…" />);
  }

  const planning = run.state === 'planning';

  if (latest === undefined) {
    return frame(
      planning ? (
        <div data-testid="plan-planning">
          <LoadingBlock testid="plan-planning-loader" text="Planning your run…" />
          <p className="muted" style={{ textAlign: 'center', fontSize: 12.5 }}>The planner reads the repository, drafts the tasks, then a reviewer checks the plan. This takes a few minutes.</p>
        </div>
      ) : (
        <LoadingBlock testid="plan-loading" />
      ),
    );
  }

  const shown = older ?? latest;
  const readOnly = run.state !== 'awaiting_approval' || shown.plan.version !== latest.plan.version;

  const clearErrors = (): void => {
    setConflict(false);
    setFieldErrors([]);
    setSaveError(null);
    setApproveError(null);
  };

  const patchRun = (updated: Run): void => {
    dispatch({ type: 'snapshot', patch: { runs: { [runId]: updated } }, startedAtEventId: state.lastEventId });
  };

  const onSelectVersion = async (version: number): Promise<void> => {
    if (version === latest.plan.version) {
      setOlder(null);
      return;
    }
    try {
      setOlder(await api.getPlan(runId, version));
    } catch {
      // Keep the currently shown version when the fetch fails.
    }
  };

  const onSave = async (): Promise<void> => {
    const parsed = editor.parsed;
    if (parsed === null) return;
    clearErrors();
    setSaving(true);
    try {
      const saved = await api.putPlan(runId, parsed, latest.etag);
      dispatch({
        type: 'snapshot',
        patch: { plans: { [runId]: saved } },
        startedAtEventId: state.lastEventId,
      });
    } catch (e) {
      if (isApiError(e) && e.status === 412) {
        setConflict(true);
      } else if (isApiError(e) && e.status === 422 && e.problem.fields !== undefined) {
        setFieldErrors(e.problem.fields);
      } else {
        setSaveError(errorMessage(e));
      }
    } finally {
      setSaving(false);
    }
  };

  const onApprove = async (): Promise<void> => {
    clearErrors();
    setApproving(true);
    try {
      const approved = await api.approvePlan(runId, latest.etag);
      patchRun(approved);
      navigate('/runs/' + runId);
    } catch (e) {
      if (isApiError(e) && e.status === 412) {
        setConflict(true);
      } else if (isApiError(e)) {
        setApproveError({ message: e.problem.detail, fields: e.problem.fields ?? [] });
      } else {
        setApproveError({ message: errorMessage(e), fields: [] });
      }
    } finally {
      setApproving(false);
    }
  };

  const onRevise = async (instruction: string): Promise<void> => {
    clearErrors();
    try {
      const revised = await api.revisePlan(runId, instruction);
      patchRun(revised);
    } catch (e) {
      setApproveError({ message: errorMessage(e), fields: [] });
    }
  };

  const onReload = (): void => {
    clearErrors();
    setOlder(null);
    reload();
  };

  return frame(
    <>
      {planning ? (
        <div className="card" data-testid="plan-planning" role="status" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Loader active size={48} label="Revising the plan…" />
          <span>Revising the plan… the planner and reviewer are working on your change.</span>
        </div>
      ) : null}
      <PlanHeader
        detail={shown}
        onSelectVersion={(version) => {
          void onSelectVersion(version);
        }}
        approve={{ enabled: !readOnly && !editor.dirty, busy: saving || approving, onApprove: () => { void onApprove(); } }}
      />
      <PlanOverview run={run} body={editor.parsed ?? shown.plan.body} />
      <details className="card" data-testid="plan-edit-details">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Edit the plan or ask for a change</summary>
        <div className="stack" style={{ marginTop: 12 }}>
            <PlanEditor
              value={editor.text}
              readOnly={readOnly}
              errors={fieldErrors}
              onChange={editor.setText}
            />
            <ReviseBox
              disabled={readOnly || editor.dirty || planning}
              onSubmit={(instruction) => {
                void onRevise(instruction);
              }}
            />
            <PlanActions
              dirty={editor.dirty}
              canSave={editor.canSave && !readOnly}
              canApprove={!readOnly && !editor.dirty}
              showApprove={false}
              saving={saving}
              approving={approving}
              conflict={conflict}
              saveError={saveError}
              approveError={approveError}
              onSave={() => {
                void onSave();
              }}
              onApprove={() => {
                void onApprove();
              }}
              onReload={onReload}
            />
        </div>
      </details>
      {run.state !== 'awaiting_approval' && !planning ? (
        <Link to={'/runs/' + runId} data-testid="plan-run-link">
          Open run
        </Link>
      ) : null}
    </>,
  );
}
