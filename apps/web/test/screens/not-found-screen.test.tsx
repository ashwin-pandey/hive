// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { NotFoundScreen } from '../../src/screens/not-found-screen';

afterEach(() => cleanup());

describe('NotFoundScreen', () => {
  it('shows the message under screen-not-found', () => {
    render(<NotFoundScreen />);
    expect(screen.getByTestId('screen-not-found').textContent).toContain('Page not found');
  });
  it('links home to /runs', () => {
    render(<NotFoundScreen />);
    expect(screen.getByTestId('not-found-home').getAttribute('href')).toBe('/runs');
  });
  it('navigates home without a reload', async () => {
    window.history.replaceState({}, '', '/nope');
    render(<NotFoundScreen />);
    await userEvent.click(screen.getByTestId('not-found-home'));
    expect(window.location.pathname).toBe('/runs');
  });
});
