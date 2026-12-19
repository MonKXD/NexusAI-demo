# First release checklist and known limits

## A. Checked by the computer (every time)
Type check, 345 unit tests, 361 security-rule tests, the full browser run at phone and laptop size, web build. All of these ran on a **local emulator**, never on your real Firebase project.

## B. You must do these before anyone relies on the app
1. Create the Firebase project and publish `firestore.rules` (`docs/FIREBASE-SETUP.md`).
2. Add the four `VITE_FIREBASE_*` GitHub secrets (and `VITE_GOOGLE_CLIENT_ID` only if you want Gmail reminders).
3. Run the Android and Windows workflows and install both builds.
4. Two-phone test (`docs/ANDROID.md`): two roles, a complaint on one phone seen on the other, airplane mode, the board's hotspot, the fire alarm test.
5. Windows install test: SmartScreen steps, the tray icon, closing hides to the tray, the alarm sound through real speakers.
6. Flash the sensor board (`docs/HARDWARE.md`), confirm real readings, then the fire-alarm test with the board.
7. On a real phone: camera QR scan, Share, photo picking, camera pairing, visitor pass QR.
8. Open the 3D view on the oldest phone you have. Try Full detail and Light mode (top right). If both are slow, tell me.

## C. Known limits (honest list)
- **Never tested on real hardware or networks**: ESP32 boards and firmware (the history-upload change was never compiled), the gate (no gate firmware exists), phones, the Android and Windows installers, real Firebase, real UPI apps, real Gmail, Google sign-in in the apps.
- **Fire**: this is not a certified fire alarm. A sleeping phone or computer cannot sound it. Keep a real, certified alarm.
- **Gate**: can hurt people. Needs a safety stop and manual override from qualified people.
- **Phone alerts are optional and untested**: without the free push sender set up (docs/PUSH.md), alerts appear only while an app is open. Even with it, an open app must see the problem first.
- **Cameras** use no relay server on the free plan, so a strict mobile network can block video. Same Wi-Fi works best.
- **Payments are records only**; parking is marked by hand; forecasts are estimates.
- **The Windows installer is not code-signed**, so Windows shows a warning on first run.
- **Android build is a debug APK**; a Play Store build needs a signing key (later step).
- **3D view**: not a real building model; heavier on low-end devices (a Light mode switch exists and turns on by itself on devices reporting 4 or fewer cores or 4 GB or less memory, but it was never tried on a real slow phone); the camera intro move was never seen on a real device; keyboard picking is a small collapsed list in the society card.
- **Voice** was tested only with a pretend speech service.
- **Not built**: face sign-in, the AI assistant, iOS (Phase 13), macOS (Phase 14).

## D. Ready to call it "first release" when
All of B is done, you have used it for a week with a few real people, and nothing in C surprises you.
