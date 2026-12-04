import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { RoleProvider } from './RoleProvider';
import { ThemeProvider } from './theme/ThemeProvider';

function setup(path = '/home') {
  return render(
    <ThemeProvider>
      <RoleProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </RoleProvider>
    </ThemeProvider>,
  );
}

describe('app shell', () => {
  it('shows the resident tabs by default', () => {
    setup();
    const nav = screen.getByRole('navigation', { name: /resident navigation/i });
    for (const l of ['Home', 'Sensors', 'Complaints', 'Alerts', 'More']) {
      expect(within(nav).getByText(l)).toBeInTheDocument();
    }
  });

  it('never invents sensor readings or a safe fire status on Home', () => {
    setup();
    expect(screen.getByLabelText('Fire: no reading')).toHaveTextContent('--');
    expect(screen.getByLabelText('Power: no reading')).toHaveTextContent('--');
    expect(screen.queryByText(/^clear$/i)).not.toBeInTheDocument();
    expect(screen.getByText(/never shown as safe/i)).toBeInTheDocument();
  });

  it('switches the whole navigation when the demo role changes', async () => {
    const user = userEvent.setup();
    setup('/more');
    expect(screen.getByText('DEMO')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Role'), 'facility');
    const nav = screen.getByRole('navigation', { name: /facility manager navigation/i });
    expect(within(nav).getByText('Plant')).toBeInTheDocument();
    expect(within(nav).getByText('Tasks')).toBeInTheDocument();
    expect(within(nav).queryByText('Complaints')).not.toBeInTheDocument();
    expect(localStorage.getItem('nexus.demoRole')).toBe('facility');
  });

  it('sends unknown addresses back to Home', () => {
    setup('/nowhere');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/namaste/i);
  });

  it('changes theme from the More screen', async () => {
    const user = userEvent.setup();
    setup('/more');
    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('renders the decorative background hidden from screen readers', () => {
    setup();
    expect(screen.getByTestId('lattice')).toHaveAttribute('aria-hidden', 'true');
  });
});
