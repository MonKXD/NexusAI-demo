# Android app (Phase 6)

The Android app is the same web app wrapped with Capacitor, so there is one codebase.
The app files are inside the APK, so the app itself opens without internet. It still needs
internet (or the ESP32 hotspot) for fresh data and sign-in. **Not yet tested on a real phone.**

- App name: Nexus AI. App id: `app.nexusai.society` (placeholder; permanent once on the Play Store).
- Plain http is blocked everywhere except `192.168.4.1` (the ESP32 hotspot) and `localhost`.
  A board on your home Wi-Fi at another address needs that address added in
  `android/app/src/main/res/xml/network_security_config.xml`.

## Way 1: GitHub builds the APK (no installs on your computer)
1. Firebase console > Project settings > General > Your apps > Web app: note the four values
   (apiKey, authDomain, projectId, appId). They are public settings, not passwords.
2. GitHub > the repository > Settings > Secrets and variables > Actions > New repository secret.
   Add four secrets with exactly these names: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
   `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
3. GitHub > Actions > "Build Android APK (test version)" > Run workflow. Wait about 5 minutes.
4. Open the finished run, download `nexus-ai-debug-apk`, unzip it to get `app-debug.apk`.
5. Send the APK to the phone (USB, Drive, email). On the phone allow "Install unknown apps" for
   the app you opened it with, then install it.

This is a test (debug) APK. A Play Store build needs a signing key, which is a later step.

## Way 2: Android Studio on your computer
Set up on request (the owner asked to be guided step by step when ready). Short version:
`npm run android:sync`, then open the `android` folder in Android Studio and press Run.

## Two-phone test checklist
1. Install on both phones. 2. Sign in as two different roles. 3. File a complaint on phone 1,
see it on phone 2 as admin. 4. Turn on airplane mode: the app still opens, Home shows what was seen.
5. Join the ESP32 hotspot, set `http://192.168.4.1/readings` in More, see live DEMO readings.
6. Run the fire alarm test. Write down anything odd.
