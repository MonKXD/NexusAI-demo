export type ComplaintStatus = 'open' | 'inProgress' | 'resolved' | 'closed';
export type ComplaintCategory = 'water' | 'electricity' | 'lift' | 'cleaning' | 'security' | 'parking' | 'noise' | 'other';

export const CATEGORIES: { id: ComplaintCategory; label: string }[] = [
  { id: 'water', label: 'Water' },
  { id: 'electricity', label: 'Electricity' },
  { id: 'lift', label: 'Lift' },
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'security', label: 'Security' },
  { id: 'parking', label: 'Parking' },
  { id: 'noise', label: 'Noise' },
  { id: 'other', label: 'Other' },
];
export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label])) as Record<ComplaintCategory, string>;

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  open: 'Open',
  inProgress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};
export const STATUS_CHIP: Record<ComplaintStatus, string> = { open: 'warn', inProgress: '', resolved: 'ok', closed: 'muted' };

export interface Complaint {
  id: string;
  societyId: string;
  title: string;
  details: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  createdBy: string;
  createdByName: string;
  flat: string;
  assignedTo: string | null;
  assignedToName: string;
  createdAt: Date | null; // null while the server time is still being written
  updatedAt: Date | null;
  /** True while this device holds a change the server has not confirmed yet (for example filed offline). */
  pending: boolean;
}

export type NoticeType = 'complaintNew' | 'complaintUpdate' | 'complaintAssigned' | 'leakAlert' | 'powerAlert' | 'waterAlert' | 'deviceAlert' | 'cameraAlert' | 'motionAlert' | 'paymentReminder' | 'tankSoon' | 'fireAlert' | 'sosAlert' | 'helperArrival' | 'societyNotice' | 'eventNew' | 'sosReply' | 'parcelArrived' | 'lostFoundNew' | 'lostFoundReturned';

export interface Notice {
  id: string;
  type: NoticeType;
  title: string;
  body: string;
  complaintId: string;
  readBy: string[];
  /** Who wrote it (the person who pressed SOS, for an SOS notice). */
  by?: string;
  createdAt: Date | null;
}

export interface Assignee {
  uid: string;
  name: string;
}

export function formatWhen(d: Date | null): string {
  if (!d) return 'Just now';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
