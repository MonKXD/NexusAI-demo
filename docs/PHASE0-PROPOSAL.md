# Nexus AI - Phase 0 proposal (draft, awaiting your approval)

No app code exists yet. This file is a proposal only.

## 1. Decisions so far
| # | Topic | Your answer |
|---|---|---|
| Q1 | Technology | React + TypeScript, Capacitor (Android), Electron (Windows) |
| Q2 | Backend | Firebase |
| Q3 | Sensor connection | Local Wi-Fi and cloud |
| Q4 | Purpose | "All of the above" - read as: demo first, research-style logging, built safely enough to grow toward real residents (to be confirmed) |
| Q5 | AI assistant | Cloud AI online, simple rules offline |
| Q6 | Payments | Demo only |
| Q8 | Electricity | PZEM-004T v3 |
| Q10 | Tank level | Ultrasonic distance sensor |
| - | iPhone | After the first release |
| - | Design | Three samples first, you choose |

## 2. Architecture

```
 ESP32 (sensors) --Wi-Fi/HTTP GET /readings--> App (Android / Windows)   [local path, fast, works with no internet]
 ESP32 --HTTPS POST (per-device token)------> Firebase Cloud Function --> Firestore  [cloud path]
 Web browser / other devices <-- Firestore (live sync) <-- cloud path
 App <--> Firestore (offline cache on device, syncs on reconnect)
 AI assistant: App --> Cloud Function --> AI provider   (the AI key lives only on the server)
```

| Layer | Choice | Why |
|---|---|---|
| UI | React + TypeScript + Vite, one shared codebase, responsive layouts for phone and laptop | Your one-app rule |
| Web | Same build, installable web app (PWA), hosted on Firebase Hosting | No extra code |
| Android | Capacitor wraps the web build into an APK | Same code |
| Windows | Electron packages it as an installer | Needs no Rust. Can read the ESP32 over plain http without browser limits |
| Accounts | Firebase Authentication (email and password first) | Built in |
| Roles | Role stored in the user's own protected document; Firestore security rules look it up on every request | A user cannot give themselves a role. Works on the free plan |
| Data | Firestore with offline storage on device | Survives restart, syncs on reconnect |
| Server code | **None** (free plan, no Cloud Functions). Admin approvals are done by an admin signed in to the app and enforced by security rules | Free plan |
| ESP32 upload | Each ESP32 signs in as its own Firebase device account and may write only its own readings (enforced by rules) | Replaces the Cloud Function |
| AI | Firebase AI Logic (Gemini, free tier, no card), protected by App Check; key is held by Firebase, not in the app. Offline: simple rules | To be verified in Phase 11 |
| Notifications | Live in-app (Firestore listeners) and local device alerts. **No real push when the app is closed**, because sending push needs a server | Free plan limit |
| Tests | Vitest, Firebase emulator for the security rules, Playwright for screens, mock ESP32 | I can run these here |

### Things you should know before approving
1. **You chose the free plan (B2), so there are no Cloud Functions.** Consequences: no push notifications to a closed app; AI uses Firebase AI Logic instead of my own server; first super admin is set by hand in the Firebase console; free-plan quotas apply (a limit on daily reads and writes, so sensor history is sampled sparsely).
2. **Web browsers cannot read the ESP32 directly** from an https website (browser rule). Web uses the cloud path. Android and Windows use both.
3. **Local sensor path with phone:** phone and ESP32 must be on the same Wi-Fi, or the phone joins the ESP32's own hotspot (192.168.4.1, which has no internet).
4. **Offline conflict rule:** edits made offline sync later; for the same field, the latest edit wins. Things where two people must not collide (amenity booking, visitor pass use, payments) are only confirmed online and show "Pending" until then.
5. **Fire alarm sound:** plays in the app when a current reading says fire. A closed or sleeping phone app is not a reliable alarm. Push notification helps, but a physical alarm is still needed (Suggestion 6).
6. **Sensor rules (from CLAUDE.md and docs/SENSORS.md):** a missing value shows "--". No new reading for 10 seconds, or `uptimeMs` not increasing, shows "Sensor offline". Fire status is never shown as safe without a current reading. Demo data carries a visible DEMO label.
7. **ESP32 to cloud security:** each ESP32 gets its own revocable token, kept in a config file that is never committed to git. The app contains no secrets. Only Firebase's public web config is in the app, which is normal and safe because security rules protect the data.
8. **What I can and cannot test here:** type check, unit tests, security-rule tests, browser screens and the mock ESP32, yes. Real phones, the real ESP32, the Windows installer and push on a real device must be tested by you on your Windows laptop, with my step-by-step instructions. I will mark each of those as untested until you confirm.

## 3. Data model (Firestore)
All documents belong to a society, so multiple societies are separate.

| Collection | Main fields |
|---|---|
| users/{uid} | name, email, phone, status (pending / active / rejected), role, societyId, flatId |
| societies/{id} | name, address, settings |
| societies/{id}/flats/{id} | block, floor, number, residentIds |
| .../complaints/{id} | title, details, category, status, createdBy, assignedTo, photos, createdAt, updatedAt |
| .../notifications/{id} | audience (user or role), title, body, type, readBy, createdAt |
| .../devices/{id} | name, type, deviceId, lastSeen, tokenHash, firmware |
| .../sensorLatest/{deviceId} | a copy of the readings exactly as in SENSORS.md, plus receivedAt (server time) |
| .../sensorHistory/{id} | readings sampled every ~30 s, kept for charts, CSV export and forecasts |
| .../alerts/{id} | type (fire, leak, tank low), deviceId, state, raisedAt, acknowledgedBy, isTest |
| .../visitors/{id} | name, flatId, qrCodeHash, validFrom, validTo, status, entryLog |
| .../amenities/{id}, .../bookings/{id} | amenity, slot, flatId, status |
| .../parking/{slotId} | slot, status, vehicle, flatId |
| .../invoices/{id}, .../payments/{id} | flatId, amount, month, status, isDemo |
| .../utilities/... | water, electricity, solar, irrigation schedules and logs |
| .../cameras/{id} | name, source, pairing state |
| .../auditLog/{id} | who did what and when |

Roles: super admin, society admin, resident, security guard, facility manager, accountant, maintenance staff, visitor. Each rule says which role may read or write what. I will write tests that prove each role is blocked from the rest.

## 4. Screens
**Access:** Sign in, Sign up, Waiting for approval, Profile and settings, Language, Offline/online banner
**Core:** Resident dashboard, Live sensors, System health (last reading per sensor), Fire alarm screen with sound and test mode, Complaints list, New complaint, Complaint detail, Notifications
**Admin:** User approvals, Roles, Societies, Flats and residents explorer, Floor plan quick access, Audit log
**Community:** Visitor pass (QR), Visitor log, Guard scan screen, Amenity list, Booking, Parking map, Invoices, Pay (demo UPI QR), Payment trends and forecast
**Utilities and IoT:** Device list, Add/pair device, Water, Leak alerts, Electricity, Solar, Garden irrigation, Hardware prototype view
**Security:** AI security and gate control, Camera feeds, Pair phone as camera, Face sign-in
**Intelligence:** 3D digital twin, AI assistant, Voice commands, Analytics, PDF report export, Google Workspace (Gmail and Calendar)
Layout: phone uses a bottom bar; laptop uses a side menu.

## 5. Plan (matches PLAN.md; each phase needs your approval)
0. Questions and this proposal
1. Three design samples, you choose; skeleton, theme, navigation
2. Sign in, roles, approvals, security rules and tests
3. Dashboard, complaints, notifications
4. Offline storage and sync
5. Live sensors, ESP32 firmware, fire alarm (mock first, then real sensors one by one)
6. Android APK tested on two phones
7. Windows installer
8-11. Remaining features, each one confirmed with you first, simulated parts labelled DEMO
12. Final testing, README, TESTING, demo script
13. iOS (after release)

## 6. Hardware information I still need (not needed for Phase 1)
Needed before Phase 5:
- Exact board name, from the metal can on the board
- Water flow, flame, pressure and turbidity sensor labels or photos
- Pin each sensor is connected to
- Your current firmware (Arduino IDE sketch). **Remove any Wi-Fi password before sending**
