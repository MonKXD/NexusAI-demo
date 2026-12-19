# Nexus AI: owner's guide (plain words, Windows)

Nexus AI is one app for Android, Windows and the web. It is built for a society (apartment community). This guide says how to set it up, who sees what, and which parts are only a demo.

## 1. What you need once
- A Windows laptop, Node.js 22 (LTS) from nodejs.org, and Git.
- A free Google account for Firebase (the free "Spark" plan, no card).
- A GitHub account (it builds the Android and Windows apps for you, so you do not need Android Studio).

## 2. Try it now, with fake data (no accounts, nothing real)
Open PowerShell in the project folder:

    npm install
    npm run dev

Open http://localhost:5173. In this mode the app uses a pretend local database, so it is safe to click everything.
To also get pretend sensor readings, open a second PowerShell window and run:

    node tools/mock-esp32.mjs

(`node tools/mock-esp32.mjs fire` pretends there is a fire; `... disconnected` pretends the sensors are missing.)

## 3. Make it real, in this order
1. **Firebase**: follow `docs/FIREBASE-SETUP.md` (about 15 minutes). You end as the first super admin.
2. **GitHub secrets**: add four secrets named `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (GitHub > the repository > Settings > Secrets and variables > Actions). They are public settings, not passwords.
3. **Android app**: GitHub > Actions > "Build Android APK (test version)" > Run workflow. Steps in `docs/ANDROID.md`.
4. **Windows app**: GitHub > Actions > "Build Windows installer (test version)" > Run workflow. Steps and the SmartScreen warning in `docs/WINDOWS.md`.
5. **Sensor board**: `docs/HARDWARE.md` and `docs/SENSORS.md`.
6. **Optional Gmail reminders**: `docs/GOOGLE.md`.

Never put a password, a service-account key or any secret in the project or in git.

## 4. Who sees what
| Role | Main things they use |
|---|---|
| Super admin | Societies, approvals across societies. No resident screens, no 3D view. |
| Society admin | Everything in one society: approvals, society set-up, devices, water, electricity, gates, cameras, dues, analytics, 3D view with live status. |
| Resident | Home, complaints, alerts, visitor passes, amenity booking, parking view, own dues and payments, utilities view, 3D view (names only). |
| Guard | Gate screen, visitor pass check, cameras, parking marks, visitor log. |
| Facility manager | Devices, water, electricity, gates, cameras, amenities. |
| Accountant | Invoices, dues, reminders, payment trends and forecast, analytics, PDF reports. |
| Maintenance staff | Complaints and tasks they are given. |
| Visitor | A small, limited view. |
New accounts always wait for admin approval. This table is a summary; the menu in the app is the exact list for each role.

## 5. What is real and what is DEMO
- **Real once Firebase is set up**: sign-in, roles, approvals, complaints, alerts, visitor passes, amenity booking, parking marks, invoices and payment records, society directory, offline storage that syncs later.
- **Payments are records only.** The app shows a UPI QR and stores the reference the resident types. It never moves money. The accountant confirms by hand.
- **Parking** is marked by hand by the admin or guard. There are no parking sensors.
- **Sensors** show real numbers only from your own ESP32 board. Missing values show `--`. Stale values show "Sensor offline". Fire is never shown as safe without a current reading. Anything from the pretend board is labelled DEMO.
- **Gates** are DEMO gates until you link a real board, and no gate firmware exists yet. A gate can hurt people: it needs a safety stop and a manual override fitted by a qualified person.
- **Cameras** are a phone used as a camera: live only, nothing recorded, no sound.
- **Motion watch** is a simple "the picture changed" check. It is not AI.
- **Forecasts** are estimates, never made from demo data.
- **3D view** is a simple model built from the towers and flats you entered. It is not the real buildings. The walls, roads, trees and people around it are decoration. Live status colours come from your own data.
- **Voice commands** only open screens. They never pay, open gates or change anything. Your browser may send audio to its own speech service, so the app asks first.
- **Not built (you deferred them)**: face sign-in and the AI assistant.
- **Alerts** appear in the app. Phone alerts for a closed app are optional: see docs/PUSH.md (needs a free Cloudflare account). They are untested on real phones.

## 6. Every-day commands (PowerShell, in the project folder)
    npm run typecheck      check the code for mistakes
    npm test               unit tests
    npm run test:rules     database security-rule tests
    npm run e2e            browser tests (first time: npx playwright install chromium)
    npm run build          make the web app

## 7. If something goes wrong
- Blank page or sign-in error after Firebase set-up: check the four values in `.env.local` (no spaces) and that `VITE_USE_EMULATOR=false`.
- "Missing or insufficient permissions": the security rules from `firestore.rules` were not published, or the account is not approved or has the wrong role.
- Sensor shows "Sensor offline": the board is off, out of Wi-Fi range, or the address in More is wrong.

## Extra screens
- **Audit** (admin only, under Home): who approved people, changed limits or marked bills. It is a record kept by the app, not a lock-proof log.
- **Welcome tour**: each person sees a short card once. More has a button to show it again.
- Read docs/FIRE-BACKUP.md and docs/BACKUP.md before real use.
