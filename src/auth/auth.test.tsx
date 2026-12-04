import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForgotScreen } from '../screens/auth/ForgotScreen';
import { SignInScreen } from '../screens/auth/SignInScreen';
import { SignUpScreen, validateSignUp } from '../screens/auth/SignUpScreen';
import { ApprovalsScreen } from '../screens/ApprovalsScreen';
import { SocietiesScreen } from '../screens/SocietiesScreen';
import { dashboardFor, type Profile } from './types';
import * as svc from './service';

vi.mock('./service', async (orig) => ({
  ...(await orig<typeof import('./service')>()),
  signIn: vi.fn(),
  signUp: vi.fn(),
  sendReset: vi.fn(),
  listSocieties: vi.fn(),
  watchPending: vi.fn(),
  decide: vi.fn(),
  watchSocieties: vi.fn(),
  addSociety: vi.fn(),
}));
// The real module touches Firebase; only friendlyError is needed from it.
vi.mock('../firebase/config', () => ({ getFirebase: () => ({}), firebaseConfigured: true, useEmulator: false }));

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
beforeEach(() => vi.clearAllMocks());

describe('role to dashboard mapping', () => {
  it.each([
    ['superAdmin', 'super'], ['societyAdmin', 'admin'], ['resident', 'resident'], ['visitor', 'resident'],
    ['guard', 'guard'], ['facility', 'facility'], ['maintenance', 'facility'], ['accountant', 'accountant'],
  ] as const)('%s opens the %s dashboard', (role, dash) => expect(dashboardFor(role)).toBe(dash));
});

describe('sign-up validation', () => {
  const ok = { name: 'Asha', email: 'a@b.co', phone: '+91 98765 43210', password: 'longenough', societyId: 's1', flat: 'B-402', requestedRole: 'guard' };
  it('accepts a good form', () => expect(validateSignUp(ok)).toEqual({}));
  it('flags each bad field', () => {
    const e = validateSignUp({ name: '', email: 'nope', phone: '12', password: 'short', societyId: '', flat: '', requestedRole: 'superAdmin' });
    expect(Object.keys(e).sort()).toEqual(['email', 'flat', 'name', 'password', 'phone', 'requestedRole', 'societyId']);
  });
});

describe('sign-in screen', () => {
  it('asks for both fields without calling the server', async () => {
    wrap(<SignInScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/enter your email and password/i);
    expect(svc.signIn).not.toHaveBeenCalled();
  });
  it('shows one plain message for a wrong email or password', async () => {
    vi.mocked(svc.signIn).mockRejectedValue({ code: 'auth/invalid-credential' });
    wrap(<SignInScreen />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'whatever1');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That email and password do not match');
  });
});

describe('forgot password', () => {
  it('says the same thing whether or not the email has an account', async () => {
    vi.mocked(svc.sendReset).mockRejectedValue({ code: 'auth/user-not-found' });
    wrap(<ForgotScreen />);
    await userEvent.type(screen.getByLabelText('Email'), 'nobody@b.co');
    await userEvent.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/if an account exists/i);
  });
});

describe('sign-up screen', () => {
  it('lists societies to pick from and submits the chosen one', async () => {
    vi.mocked(svc.listSocieties).mockResolvedValue([{ id: 's1', name: 'Sunrise Heights' }]);
    vi.mocked(svc.signUp).mockResolvedValue();
    wrap(<SignUpScreen />);
    await screen.findByRole('option', { name: 'Sunrise Heights' });
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Phone'), '9876543210');
    await userEvent.type(screen.getByLabelText('Password'), 'longenough');
    await userEvent.selectOptions(screen.getByLabelText('Society'), 's1');
    await userEvent.type(screen.getByLabelText('Flat'), 'B-402');
    await userEvent.selectOptions(screen.getByLabelText('I am joining as'), 'guard');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(svc.signUp).toHaveBeenCalledWith(expect.objectContaining({ societyId: 's1', flat: 'B-402', requestedRole: 'guard' })));
  });
  it('offers staff and public roles but never admin', async () => {
    vi.mocked(svc.listSocieties).mockResolvedValue([]);
    wrap(<SignUpScreen />);
    const opts = within(screen.getByLabelText('I am joining as')).getAllByRole('option').map((o) => o.textContent);
    expect(opts).toEqual(['Resident', 'Security guard', 'Facility manager', 'Accountant', 'Maintenance staff', 'Visitor']);
    expect(await screen.findByText(/no societies are set up/i)).toBeInTheDocument();
  });
  it('shows field errors and does not call the server for a bad form', async () => {
    vi.mocked(svc.listSocieties).mockResolvedValue([]);
    wrap(<SignUpScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThanOrEqual(5);
    expect(svc.signUp).not.toHaveBeenCalled();
  });
});

describe('approvals screen', () => {
  const person: Profile = { uid: 'u1', name: 'Rohan', email: 'r@b.co', phone: '999', societyId: 's1', flat: 'A-1', status: 'pending', role: 'resident' };
  const admin: Profile = { ...person, uid: 'a1', name: 'Admin', role: 'societyAdmin', status: 'active' };
  const feed = (list: Profile[]) => vi.mocked(svc.watchPending).mockImplementation((_m, cb) => { cb(list); return () => {}; });

  it('a society admin can pick staff roles but never admin', async () => {
    feed([person]);
    render(<ApprovalsScreen me={admin} />);
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toContain('Security guard');
    expect(options).not.toContain('Society admin');
  });
  it('the super admin can also make society admins', () => {
    feed([person]);
    render(<ApprovalsScreen me={{ ...admin, role: 'superAdmin' }} />);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain('Society admin');
  });
  it('approves with the chosen role', async () => {
    feed([person]);
    vi.mocked(svc.decide).mockResolvedValue();
    render(<ApprovalsScreen me={admin} />);
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'guard');
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(svc.decide).toHaveBeenCalledWith(admin, person, 'active', 'guard');
  });
  it('pre-selects the role the person asked for, and the admin can change it', async () => {
    feed([{ ...person, requestedRole: 'accountant' }]);
    vi.mocked(svc.decide).mockResolvedValue();
    render(<ApprovalsScreen me={admin} />);
    expect(screen.getByLabelText('Role')).toHaveValue('accountant');
    expect(screen.getByText(/asked for: accountant/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(svc.decide).toHaveBeenCalledWith(admin, expect.anything(), 'active', 'accountant');
  });
  it('rejects', async () => {
    feed([person]);
    vi.mocked(svc.decide).mockResolvedValue();
    render(<ApprovalsScreen me={admin} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(svc.decide).toHaveBeenCalledWith(admin, person, 'rejected', 'resident');
  });
  it('shows an empty state', () => {
    feed([]);
    render(<ApprovalsScreen me={admin} />);
    expect(screen.getByText(/no one is waiting/i)).toBeInTheDocument();
  });
});

describe('societies screen', () => {
  const feedS = (l: { id: string; name: string }[]) => vi.mocked(svc.watchSocieties).mockImplementation((cb) => { cb(l); return () => {}; });
  it('lists societies and adds a new one', async () => {
    feedS([{ id: 's1', name: 'Sunrise Heights' }]);
    vi.mocked(svc.addSociety).mockResolvedValue();
    render(<SocietiesScreen />);
    expect(screen.getByText('Sunrise Heights')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Society name'), 'Hillside');
    await userEvent.type(screen.getByLabelText('Address (optional)'), '1 Hill Rd');
    await userEvent.click(screen.getByRole('button', { name: 'Add society' }));
    expect(svc.addSociety).toHaveBeenCalledWith('Hillside', '1 Hill Rd');
    expect(await screen.findByRole('status')).toHaveTextContent(/hillside added/i);
  });
  it('refuses an empty or duplicate name without calling the server', async () => {
    feedS([{ id: 's1', name: 'Sunrise Heights' }]);
    render(<SocietiesScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Add society' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/enter the society name/i);
    await userEvent.type(screen.getByLabelText('Society name'), 'sunrise heights');
    await userEvent.click(screen.getByRole('button', { name: 'Add society' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/already exists/i);
    expect(svc.addSociety).not.toHaveBeenCalled();
  });
});
