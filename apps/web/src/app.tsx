import type { ReactElement } from 'react';
import type { RunState } from './api/types';
import { AppShell } from './components/app-shell';
import { BannerRegion } from './components/banner-region';
import { Header } from './components/header';
import { Topbar } from './components/topbar';
import { Notices } from './components/notices';
import { AccountsScreen } from './screens/accounts-screen';
import { SettingsScreen } from './screens/settings-screen';
import { NotFoundScreen } from './screens/not-found-screen';
import { PlanReviewScreen } from './screens/plan-review-screen';
import { RunDetailScreen } from './screens/run-detail-screen';
import { RunsListScreen } from './screens/runs-list-screen';
import { useRoute } from './router';
import type { Route } from './router';
import { useConnection } from './state/use-connection';
import { useNow } from './state/use-now';
import { useStore } from './state/use-store';

function renderScreen(route: Route): ReactElement | null {
  switch (route.name) {
    case 'redirect':
      return null;
    case 'runs':
      return (
        <RunsListScreen
          key={'runs:' + (route.state ?? '')}
          stateFilter={route.state as RunState | null}
        />
      );
    case 'run':
      return (
        <RunDetailScreen
          key={'run:' + route.runId}
          runId={route.runId}
          taskId={route.taskId}
          phase={route.phase}
          tab={route.tab}
        />
      );
    case 'plan':
      return <PlanReviewScreen key={'plan:' + route.runId} runId={route.runId} />;
    case 'accounts':
      return <AccountsScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'not_found':
      return <NotFoundScreen />;
  }
}

export function App(): ReactElement {
  const route = useRoute();
  const { state } = useStore();
  const nowMs = useNow();
  useConnection(route.name === 'runs' ? (route.state as RunState | null) : null);

  return (
    <AppShell>
      <Header />
      <div className="wrap">
        <Topbar
          route={route}
          conn={state.conn}
          github={state.github}
          accounts={Object.values(state.accounts)}
          profiles={Object.values(state.profiles)}
          sessions={Object.values(state.sessions)}
        />
        <BannerRegion
          github={state.github}
          accounts={Object.values(state.accounts)}
          nowMs={nowMs}
          showLimit={route.name !== 'run'}
        />
        <Notices notices={state.notices} />
        <main>{renderScreen(route)}</main>
      </div>
    </AppShell>
  );
}
