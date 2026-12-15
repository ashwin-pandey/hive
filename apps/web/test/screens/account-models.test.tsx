// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfilesList } from '../../src/components/profiles-list';
import { ProfileForm } from '../../src/components/profile-form';
import { renderScreen } from '../helpers/render';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const s = stateFromFixture('running');
const profiles = Object.values(s.profiles);
const A = 'a_4kx9m2';
const GET = `GET /v1/accounts/${A}/models`;
const found = { source: 'cli', models: [{ id: 'gem-a', label: 'Gem A' }, { id: 'gem-b', label: 'Gem B' }], message: null };

describe('model discovery in the dropdowns', () => {
  it('the add-profile dropdown lists the models the account offers', async () => {
    renderScreen(<ProfileForm accountId={A} settings={s.settings!} provider="antigravity" />, { fixture: 'running', extra: { [GET]: { status: 200, body: found } } });
    await waitFor(() => expect((screen.getByTestId('profile-model') as HTMLSelectElement).tagName).toBe('SELECT'));
    const opts = [...(screen.getByTestId('profile-model') as HTMLSelectElement).options].map((o) => o.textContent);
    expect(opts).toEqual(['Gem A (gem-a)', 'Gem B (gem-b)']);
  });
  it('a profile row shows the discovered models and keeps a current model that is no longer offered', async () => {
    renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running', extra: { [GET]: { status: 200, body: found } } });
    await waitFor(() => expect([...(screen.getByTestId('profile-model-pf_7bq2zc') as HTMLSelectElement).options].map((o) => o.value)).toEqual(['gem-a', 'gem-b', 'sonnet']));
    expect((screen.getByTestId('profile-model-pf_7bq2zc') as HTMLSelectElement).value).toBe('sonnet');
  });
  it('falls back to the built-in suggestions when the account cannot list its models', async () => {
    renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running', extra: { [GET]: { status: 200, body: { source: 'unavailable', models: [], message: 'sign in' } } } });
    await waitFor(() => expect(screen.getByTestId('profile-model-pf_7bq2zc')).toBeTruthy());
    expect([...(screen.getByTestId('profile-model-pf_7bq2zc') as HTMLSelectElement).options].map((o) => o.value)).toEqual(['opus', 'sonnet', 'haiku']);
  });
});
