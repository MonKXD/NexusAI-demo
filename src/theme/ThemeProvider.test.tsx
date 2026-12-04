import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeProvider';

function Probe() {
  const { choice, resolved, setChoice } = useTheme();
  return (
    <>
      <span data-testid="state">{`${choice}/${resolved}`}</span>
      <button onClick={() => setChoice('dark')}>dark</button>
      <button onClick={() => setChoice('light')}>light</button>
    </>
  );
}

function mockDark(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q) =>
      ({ matches, media: q, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
  );
}

describe('ThemeProvider', () => {
  it('follows the device by default', () => {
    mockDark(true);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state')).toHaveTextContent('system/dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
  it('lets the user override and remembers the choice', () => {
    mockDark(false);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    act(() => screen.getByText('dark').click());
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('nexus.theme')).toBe('dark');
  });
  it('ignores a corrupted saved value', () => {
    mockDark(false);
    localStorage.setItem('nexus.theme', 'purple');
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state')).toHaveTextContent('system/light');
  });
});
