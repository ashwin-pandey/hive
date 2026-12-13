// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoadingBlock } from '../../src/components/loading-block';
import { EmptyBlock } from '../../src/components/empty-block';
import { ErrorBlock } from '../../src/components/error-block';
import { ApiError } from '../../src/api/api-error';
import type { Problem } from '../../src/api/types';

afterEach(() => cleanup());
const problem: Problem = { type: 't', title: 'Not found', status: 404, code: 'not_found', detail: 'Run not found', retryable: false, request_id: 'r' };

describe('LoadingBlock', () => {
  it('renders under its test id with a status role', () => {
    render(<LoadingBlock testid="runs-loading" />);
    const el = screen.getByTestId('runs-loading');
    expect(el.getAttribute('role')).toBe('status');
    expect(el.textContent).toBe('Loading...');
  });
});

describe('EmptyBlock', () => {
  it('shows the given text', () => {
    render(<EmptyBlock testid="runs-empty" text="No runs yet. Start one above." />);
    expect(screen.getByTestId('runs-empty').textContent).toBe('No runs yet. Start one above.');
  });
});

describe('ErrorBlock', () => {
  it('shows problem.detail and a retry button named <testid>-retry', async () => {
    const onRetry = vi.fn();
    render(<ErrorBlock testid="run-error" problem={problem} onRetry={onRetry} />);
    expect(screen.getByTestId('run-error').getAttribute('role')).toBe('alert');
    expect(screen.getByTestId('run-error').textContent).toContain('Run not found');
    await userEvent.click(screen.getByTestId('run-error-retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
  it('accepts an ApiError by using its problem detail', () => {
    render(<ErrorBlock testid="e" problem={new ApiError(problem)} onRetry={() => undefined} />);
    expect(screen.getByTestId('e').textContent).toContain('Run not found');
  });
  it('accepts a plain Error by using its message', () => {
    render(<ErrorBlock testid="e" problem={new Error('boom')} onRetry={() => undefined} />);
    expect(screen.getByTestId('e').textContent).toContain('boom');
  });
  it('retry is a real button', () => {
    render(<ErrorBlock testid="e" problem={problem} onRetry={() => undefined} />);
    expect(screen.getByTestId('e-retry').tagName).toBe('BUTTON');
    expect(screen.getByTestId('e-retry').textContent).toBe('Retry');
  });
});
