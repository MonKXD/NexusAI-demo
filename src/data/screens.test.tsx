import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../auth/types';
import { AlertsScreen } from '../screens/AlertsScreen';
import { ComplaintDetailScreen } from '../screens/complaints/ComplaintDetailScreen';
import { ComplaintsScreen } from '../screens/complaints/ComplaintsScreen';
import { NewComplaintScreen } from '../screens/complaints/NewComplaintScreen';
import { ComplaintInbox } from '../screens/complaints/StaffComplaintsScreen';
import * as data from './service';
import type { Complaint, Notice } from './types';

let profile: Profile;
vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ state: { phase: 'in', profile }, signOut: vi.fn() }),
  useAuthOptional: () => ({ state: { phase: 'in', profile }, signOut: vi.fn() }),
}));
vi.mock('../firebase/config', () => ({ getFirebase: () => ({}), firebaseConfigured: true, useEmulator: false }));
let noticeCtx: { notices: Notice[] | null; unread: number; error: string; markRead: ReturnType<typeof vi.fn> };
let onlineNow = true;
vi.mock('./NoticesProvider', () => ({ useNotices: () => noticeCtx, useOnline: () => onlineNow }));
vi.mock('./service', () => ({
  watchComplaints: vi.fn(),
  watchComplaint: vi.fn(),
  watchAssignees: vi.fn(),
  createComplaint: vi.fn(),
  changeStatus: vi.fn(),
  assignComplaint: vi.fn(),
}));

const P = (o: Partial<Profile>): Profile => ({ uid: 'u1', name: 'Rita Resident', email: 'r@x.co', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const C = (o: Partial<Complaint> = {}): Complaint => ({
  id: 'c1', societyId: 's1', title: 'Lift stuck', details: 'Block B', category: 'lift', status: 'open', createdBy: 'u1', createdByName: 'Rita Resident', flat: 'A-1',
  assignedTo: null, assignedToName: '', createdAt: new Date('2026-01-02T10:00:00'), updatedAt: new Date('2026-01-02T10:00:00'), pending: false, ...o,
});
const feed = (l: Complaint[]) => vi.mocked(data.watchComplaints).mockImplementation((_m, cb) => { cb(l); return () => {}; });
const feedOne = (c: Complaint | null) => vi.mocked(data.watchComplaint).mockImplementation((_m, _i, cb) => { cb(c); return () => {}; });
const at = (ui: React.ReactElement, path = '/x') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="*" element={ui} /></Routes></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  onlineNow = true;
  profile = P({});
  noticeCtx = { notices: [], unread: 0, error: '', markRead: vi.fn() };
  vi.mocked(data.watchAssignees).mockImplementation((_m, cb) => { cb([{ uid: 'm1', name: 'Manoj' }]); return () => {}; });
});

describe('resident complaints list', () => {
  it('shows a friendly empty state', () => {
    feed([]);
    at(<ComplaintsScreen />);
    expect(screen.getByText(/sab theek hai/i)).toBeInTheDocument();
  });
  it('shows active ones by default and finished ones on request', async () => {
    feed([C(), C({ id: 'c2', title: 'Old leak', status: 'closed' })]);
    at(<ComplaintsScreen />);
    expect(screen.getByText('Lift stuck')).toBeInTheDocument();
    expect(screen.queryByText('Old leak')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Closed' }));
    expect(screen.getByText('Old leak')).toBeInTheDocument();
  });
  it('status is shown in words, not colour alone', () => {
    feed([C({ status: 'inProgress' })]);
    at(<ComplaintsScreen />);
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });
});

describe('new complaint', () => {
  it('checks the form and does not call the server when it is incomplete', async () => {
    at(<NewComplaintScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Send complaint' }));
    expect((await screen.findAllByRole('alert')).length).toBe(2);
    expect(data.createComplaint).not.toHaveBeenCalled();
  });
  it('sends category, title and details', async () => {
    vi.mocked(data.createComplaint).mockResolvedValue('new1');
    at(<NewComplaintScreen />);
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'water');
    await userEvent.type(screen.getByLabelText('Title'), 'No water');
    await userEvent.type(screen.getByLabelText('Details (optional)'), 'Since morning');
    await userEvent.click(screen.getByRole('button', { name: 'Send complaint' }));
    await waitFor(() => expect(data.createComplaint).toHaveBeenCalledWith(profile, { category: 'water', title: 'No water', details: 'Since morning' }));
  });
  it('offers the eight categories', () => {
    at(<NewComplaintScreen />);
    const opts = within(screen.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent);
    expect(opts.slice(1)).toEqual(['Water', 'Electricity', 'Lift', 'Cleaning', 'Security', 'Parking', 'Noise', 'Other']);
  });
});

describe('complaint detail by role', () => {
  it('resident can withdraw an open complaint', async () => {
    feedOne(C());
    vi.mocked(data.changeStatus).mockResolvedValue();
    at(<ComplaintDetailScreen />, '/complaint/c1');
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw complaint' }));
    expect(data.changeStatus).toHaveBeenCalledWith(profile, expect.objectContaining({ id: 'c1' }), 'closed');
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument();
  });
  it('resident can confirm or reopen once resolved', async () => {
    feedOne(C({ status: 'resolved' }));
    vi.mocked(data.changeStatus).mockResolvedValue();
    at(<ComplaintDetailScreen />, '/complaint/c1');
    await userEvent.click(screen.getByRole('button', { name: 'No, reopen' }));
    expect(data.changeStatus).toHaveBeenCalledWith(profile, expect.anything(), 'open');
  });
  it('a resident has no manage controls', () => {
    feedOne(C());
    at(<ComplaintDetailScreen />, '/complaint/c1');
    expect(screen.queryByText('Manage')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Assign to')).not.toBeInTheDocument();
  });
  it('admin can assign and change status', async () => {
    profile = P({ uid: 'a1', role: 'societyAdmin', name: 'Asha' });
    feedOne(C());
    vi.mocked(data.assignComplaint).mockResolvedValue();
    vi.mocked(data.changeStatus).mockResolvedValue();
    at(<ComplaintDetailScreen />, '/complaint/c1');
    await userEvent.selectOptions(screen.getByLabelText('Assign to'), 'm1');
    expect(data.assignComplaint).toHaveBeenCalledWith(profile, expect.anything(), { uid: 'm1', name: 'Manoj' });
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'resolved');
    expect(data.changeStatus).toHaveBeenCalledWith(profile, expect.anything(), 'resolved');
    expect(screen.queryByRole('button', { name: /withdraw/i })).not.toBeInTheDocument();
  });
  it('maintenance can start and finish only their own job', async () => {
    profile = P({ uid: 'm1', role: 'maintenance', name: 'Manoj' });
    feedOne(C({ assignedTo: 'm1', assignedToName: 'Manoj' }));
    vi.mocked(data.changeStatus).mockResolvedValue();
    const { unmount } = at(<ComplaintDetailScreen />, '/complaint/c1');
    await userEvent.click(screen.getByRole('button', { name: 'Start work' }));
    expect(data.changeStatus).toHaveBeenCalledWith(profile, expect.anything(), 'inProgress');
    expect(screen.queryByLabelText('Assign to')).not.toBeInTheDocument();
    unmount();
    feedOne(C({ assignedTo: 'someone-else' }));
    at(<ComplaintDetailScreen />, '/complaint/c1');
    expect(screen.queryByRole('button', { name: 'Start work' })).not.toBeInTheDocument();
  });
  it('says so plainly when the complaint is missing or not allowed', () => {
    feedOne(null);
    at(<ComplaintDetailScreen />, '/complaint/zzz');
    expect(screen.getByRole('heading', { name: /not found/i })).toBeInTheDocument();
  });
});

describe('offline behaviour', () => {
  it('shows Pending on a complaint that is only saved on this device', () => {
    feed([C({ pending: true })]);
    at(<ComplaintsScreen />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
  it('explains a pending complaint on its page and holds back changes', () => {
    feedOne(C({ pending: true }));
    at(<ComplaintDetailScreen />, '/complaint/c1');
    expect(screen.getByText(/saved on this device/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw complaint' })).toBeDisabled();
  });
  it('holds back every status change while offline and says why', () => {
    onlineNow = false;
    profile = P({ uid: 'a1', role: 'societyAdmin' });
    feedOne(C());
    at(<ComplaintDetailScreen />, '/complaint/c1');
    expect(screen.getByLabelText('Status')).toBeDisabled();
    expect(screen.getByLabelText('Assign to')).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(/need a connection/i);
  });
  it('maintenance cannot start work offline either', () => {
    onlineNow = false;
    profile = P({ uid: 'm1', role: 'maintenance' });
    feedOne(C({ assignedTo: 'm1' }));
    at(<ComplaintDetailScreen />, '/complaint/c1');
    expect(screen.getByRole('button', { name: 'Start work' })).toBeDisabled();
  });
});

describe('staff inbox', () => {
  it('counts active and unassigned complaints, hides finished ones until asked', async () => {
    profile = P({ uid: 'a1', role: 'societyAdmin' });
    feed([C(), C({ id: 'c2', title: 'Leak', assignedTo: 'm1', assignedToName: 'Manoj', status: 'inProgress' }), C({ id: 'c3', title: 'Done thing', status: 'closed' })]);
    at(<ComplaintInbox />);
    expect(screen.getByText(/2 active · 1 unassigned/)).toBeInTheDocument();
    expect(screen.queryByText('Done thing')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /show finished \(1\)/i }));
    expect(screen.getByText('Done thing')).toBeInTheDocument();
  });
  it('maintenance sees a jobs-only empty message', () => {
    profile = P({ uid: 'm1', role: 'maintenance' });
    feed([]);
    at(<ComplaintInbox />);
    expect(screen.getByText('No jobs assigned to you.')).toBeInTheDocument();
  });
});

describe('alerts', () => {
  const N = (o: Partial<Notice> = {}): Notice => ({ id: 'n1', type: 'complaintUpdate', title: 'Your complaint is now resolved', body: 'Lift stuck', complaintId: 'c1', readBy: [], createdAt: new Date(), ...o });
  it('never says everything is safe: sensor alerts show no live data', () => {
    at(<AlertsScreen />);
    expect(screen.getByText('No live data yet')).toBeInTheDocument();
    expect(screen.queryByText(/all clear|^safe$|no fire/i)).not.toBeInTheDocument();
  });
  it('marks a notice as read when it is opened', async () => {
    noticeCtx.notices = [N()];
    at(<AlertsScreen />);
    expect(screen.getByText('New')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /resolved/i }));
    expect(noticeCtx.markRead).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1' }));
  });
  it('does not mark again if already read', async () => {
    noticeCtx.notices = [N({ readBy: ['u1'] })];
    at(<AlertsScreen />);
    expect(screen.queryByText('New')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /resolved/i }));
    expect(noticeCtx.markRead).not.toHaveBeenCalled();
  });
  it('shows an empty state', () => {
    at(<AlertsScreen />);
    expect(screen.getByText('No notices yet.')).toBeInTheDocument();
  });
});
