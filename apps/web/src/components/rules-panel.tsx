import { useState } from 'react';
import type { ReactElement } from 'react';
import type { Profile } from '../api/types';
import { PRESETS, PRESET_ORDER } from '../lib/presets';
import type { PresetKey } from '../lib/presets';
import { roleCoverage } from '../lib/role-coverage';

export function RulesPanel(props: { profiles: Profile[] }): ReactElement {
  const { qaNeedsOtherProfile } = roleCoverage(props.profiles);
  const [view, setView] = useState<PresetKey>('strict');
  const preset = PRESETS[view];
  return (
    <div className="stack" data-testid="rules-panel">
      <div className="card">
        <h2>What a session loads</h2>
        <p className="muted" style={{ margin: '4px 0 12px' }}>
          Sessions started by Hive run with the account&apos;s own clean configuration folder. Only the task and its
          permission policy reach them, so your personal setup never changes how an agent behaves.
        </p>
        <div className="two">
          <div>
            <b>Loaded</b>
            <ul>
              <li>The universal instructions for the role</li>
              <li>The task: spec, exit contract, memory notes, guidance</li>
              <li>The permission policy for the task</li>
            </ul>
          </div>
          <div>
            <b>Not loaded</b>
            <ul>
              <li>Your personal CLAUDE.md and auto-memory</li>
              <li>Your user settings and hooks</li>
              <li>Your plugins and skills</li>
              <li>Your personal MCP servers</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="card" data-testid="rules-qa">
        <div className="row wrapf">
          <h2>QA independence</h2>
          <span className="sp" />
          <span className="chip c-info">QA profile differs from the builder profile</span>
        </div>
        <p className="muted" style={{ margin: '8px 0' }}>
          QA never reuses the builder&apos;s session, and a run needs a QA profile that is not the builder profile.
        </p>
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 8,
            background: qaNeedsOtherProfile ? 'var(--sun-soft)' : 'var(--leaf-soft)',
          }}
        >
          {qaNeedsOtherProfile
            ? 'Only one profile builds and it is also the only QA profile. Tasks will wait for QA until you add another.'
            : 'Every builder profile has a different QA profile available.'}
        </div>
      </div>
      <div className="card" data-testid="rules-permissions">
        <div className="row wrapf">
          <h2>Permissions for unattended sessions</h2>
          <span className="sp" />
          <div className="seg" role="group" aria-label="Preset">
            {PRESET_ORDER.map((key) => (
              <button
                key={key}
                type="button"
                data-testid={'rules-preset-' + key}
                aria-pressed={view === key}
                disabled={!PRESETS[key].available}
                title={PRESETS[key].available ? undefined : 'Coming soon, once containers are built'}
                onClick={() => setView(key)}
              >
                {PRESETS[key].label}
                {PRESETS[key].available ? '' : ' (coming soon)'}
              </button>
            ))}
          </div>
        </div>
        <p className="muted" style={{ margin: '8px 0' }} data-testid="rules-preset-mode">
          {preset.mode} You choose the preset for each run when you start it; Strict is the default.
        </p>
        <div className="two">
          <div>
            <b>Allowed without asking</b>
            <ul>{preset.allowed.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div>
            <b>Always denied</b>
            <ul>{preset.denied.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
        <p className="muted" style={{ fontSize: 12.5, margin: '10px 0 0' }}>
          Anything not on either list is <b>denied and logged</b>, never left hanging. Hive does not enforce network
          limits in version 1, so use it only on repositories you trust.
        </p>
        <div className="dsec" data-testid="rules-enforcement">
          <b>How each provider enforces this</b>
          <ul style={{ fontSize: 13, margin: '6px 0 0' }}>
            <li><b>Claude Code:</b> the allow and deny lists above, applied by Claude Code itself.</li>
            <li><b>Antigravity:</b> the same lists, applied by a hook that checks every tool call before it runs. Anything not allowed is denied, and web, browser and other extra tools are always denied.</li>
            <li><b>Codex:</b> a sandbox instead of an allow list. It can only write inside the task folder, has no network, and the denied commands (such as <code>git push</code>) are forbidden. Other ordinary commands inside the folder can run.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
