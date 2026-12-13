// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusBadge } from '../../src/components/status-badge';
import { Banner } from '../../src/components/banner';

afterEach(() => cleanup());

describe('StatusBadge', () => {
  it('renders the label with the tone on a badge', () => {
    render(<StatusBadge tone="leaf" label="Merged" />);
    const el = screen.getByTestId('status-badge');
    expect(el.textContent).toBe('Merged');
    expect(el.getAttribute('data-tone')).toBe('leaf');
    expect(el.className).toContain('badge');
  });
  it('has a decorative dot', () => {
    render(<StatusBadge tone="rust" label="Failed" />);
    const dot = screen.getByTestId('status-badge').querySelector('.badge-dot');
    expect(dot).not.toBeNull();
    expect(dot?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Banner', () => {
  it('renders children under the given test id with the tone', () => {
    render(<Banner tone="sun" testid="banner-x">hello</Banner>);
    const el = screen.getByTestId('banner-x');
    expect(el.textContent).toBe('hello');
    expect(el.getAttribute('data-tone')).toBe('sun');
    expect(el.className).toContain('banner');
  });
  it('uses role status for sun and blue, alert for rust', () => {
    render(<><Banner tone="sun" testid="a">a</Banner><Banner tone="blue" testid="b">b</Banner><Banner tone="rust" testid="c">c</Banner></>);
    expect(screen.getByTestId('a').getAttribute('role')).toBe('status');
    expect(screen.getByTestId('b').getAttribute('role')).toBe('status');
    expect(screen.getByTestId('c').getAttribute('role')).toBe('alert');
  });
});
