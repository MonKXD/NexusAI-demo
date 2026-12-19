# Offline use and syncing (Phase 4)

## What works with no internet
- Anything you have already opened on this device (complaints, notices, your profile) is saved by Firestore and shown again, even after closing and reopening. A banner says **"You are offline"** so you know the data may be out of date.
- **Filing a complaint** works. It is saved on the device, shown as **Pending**, and sent automatically when the connection returns. The admin and facility manager notices are sent with it.
- **Marking notices as read** works and syncs later.

## What needs a connection (on purpose)
Changing a complaint's **status or assignee** (by the resident, admin, facility manager or maintenance staff) is held back while offline, and the buttons are greyed out with a note. This stops two people from overwriting each other. Later phases will apply the same rule to anything where two people must not collide: amenity bookings, visitor pass use and payments.

## Conflict rule
- Ordinary edits made offline: **the latest edit wins**, field by field.
- Status changes, assignments, bookings, payments: confirmed online only, so no conflict can happen.
- If a change made offline is refused after reconnecting (for example your access changed), a red message tells you and the change is dropped.

## Limits you should know
- **Signing in for the first time needs internet.** After that you stay signed in.
- **Opening the app itself while offline** needs the app files on the device. The installed Android app (Phase 6) and Windows app (Phase 7) carry them; the website needs the PWA step, which comes with the hosting setup.
- Phone alerts when the app is closed are optional and need the free push sender (docs/PUSH.md). They do not work offline.
- Data not yet opened on this device cannot be shown offline.

## How to test offline yourself
- **Mac or Windows browser (easiest):** open the app, sign in, open Complaints. In Chrome press F12, open the **Network** tab, set **Throttling** to **Offline**. File a complaint: it shows **Pending**. Set Throttling back to **No throttling** and wait a few seconds: Pending disappears.
- **Android phone (Phase 6):** turn on **Airplane mode**, then do the same. Turn it off to sync.
- **Windows laptop (Phase 7):** disconnect Wi-Fi from the taskbar, then reconnect.
Automated browser tests do the same by cutting the connection (e2e/phase4.spec.ts).
