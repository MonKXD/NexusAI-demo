import type { AccountRole } from '../auth/types';

export interface TourContent { title: string; points: string[] }

/** What every role is told: what the marks on screen mean. Matches the app's rules about readings. */
const COMMON = [
  'A dash (--) means there is no reading yet. "Sensor offline" means the board went quiet. Anything labelled DEMO is pretend data.',
  'Alerts, reminders and fire warnings appear only while the app is open on a screen.',
];

const BY_ROLE: Record<AccountRole, string[]> = {
  resident: [
    'Home shows your bills, alerts and live sensor readings.',
    'Complaints: tell the admin about a problem and follow it.',
    'Visitor passes, amenity booking and parking are under Home and More.',
    'Payments are records only: pay in your own UPI app, send the reference, and the accountant confirms.',
  ],
  societyAdmin: [
    'Review people (Requests) first: new accounts wait for you.',
    'Society, then Manage: add towers and flats. The 3D view is built from them.',
    'Water, Electricity, Devices, Gate, Cameras and Audit are under Home and More.',
    'Audit shows who changed approvals, limits and bills.',
  ],
  superAdmin: [
    'Societies: add a society, then approve its admin in Requests.',
    'You look after societies, not the day-to-day screens of one society.',
  ],
  guard: [
    'Visitors: scan or type a pass code to check someone in.',
    'Gate and Cameras are live views. A gate can hurt people: look before you open it.',
    'Parking: mark bays in use or free by hand. There are no parking sensors.',
  ],
  facility: [
    'Devices, Water and Electricity show your sensor boards and tank.',
    'Gate and Cameras are under Home. A phone can be used as a camera.',
    'Amenities: set opening hours and slot sizes.',
  ],
  accountant: [
    'Invoices: create monthly bills, add a charge, confirm payments.',
    'Dues and Reminders show who has not paid. Analytics makes a PDF report.',
    'Payments are records only: no money moves through the app.',
  ],
  maintenance: [
    'Work list shows the complaints given to you. Update the status as you go.',
  ],
  visitor: [
    'You have a small, limited view. Ask the admin if you need more.',
  ],
  device: [
    'This is a sensor board login. It is not meant for people.',
  ],
};

export function tourFor(role: AccountRole): TourContent {
  return { title: 'Welcome to Nexus AI', points: [...(BY_ROLE[role] ?? []), ...COMMON] };
}

/** One "seen" mark per person, kept on this device. */
export const tourKey = (uid: string) => `nexus.tour.${uid}`;
export const TOUR_EVENT = 'nexus:tour';
