# Google Calendar and Gmail (Phase 11b)

## Add to Google Calendar (works now)

Residents see **Add to Google Calendar** on an amenity booking and **Add due date to Google Calendar** on an unpaid bill.
It opens a prefilled page on calendar.google.com in a new tab. There is no sign-in, no key and nothing to set up. The person
checks the event and presses Save on Google's page. The app sends nothing to Google by itself.

## E-mail reminders with Gmail (needs setup, admin only)

The admin can e-mail a flat's reminder from **their own Gmail**. The app has no server, so Google asks the admin to sign in
on this device, and the app gets a short-lived token that can only **send** mail. Nothing is stored. The accountant cannot
send e-mail because the accountant is not allowed to see residents' e-mail addresses (a privacy rule).

Until you finish these steps the screen says "E-mail with Gmail: not set up yet".

1. Open https://console.cloud.google.com and make (or pick) a project.
2. APIs and services, Library: turn on the **Gmail API**.
3. APIs and services, OAuth consent screen: choose **External**, fill in the app name and your e-mail, add the scope
   `.../auth/gmail.send`, and add your own Gmail as a **Test user**. Keep it in "Testing" mode (no Google review is needed for
   a few test users; a public app would need Google's review because `gmail.send` is a sensitive scope).
4. Credentials, Create credentials, **OAuth client ID**, type **Web application**. Under "Authorised JavaScript origins" add
   the address the app runs on (for example `https://your-site.web.app`, and `http://localhost:5173` while testing).
5. Copy the client ID (it ends in `.apps.googleusercontent.com`). It is public, not a secret.
6. On your computer put it in `.env.local` (Windows: Notepad, save as `.env.local`):

   ```
   VITE_GOOGLE_CLIENT_ID=1234567890-abcdef.apps.googleusercontent.com
   ```

   For the GitHub builds add a repository secret called `VITE_GOOGLE_CLIENT_ID` with the same value.

## What is not tested

Real Gmail sending was never run (this build environment cannot reach Google). Only the message building and the screen
states are tested. Google's sign-in window may not work inside the Android app or the Windows installer (they do not run on
a normal web address); use the web version for e-mail until that is checked on a real device.
