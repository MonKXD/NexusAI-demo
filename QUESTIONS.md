# Decisions (answer like: 1A, 2B, 3A)
(R) = recommended

## Already answered (do not ask again)
- Visual style: show me three samples first
- ESP32 board and sensors: all working (ask for models, pins and current firmware)
- iPhone: later, after Android and Windows
- First release: all features

## Still open
1. App technology
   A. React + TypeScript, Capacitor (mobile), Tauri or Electron (Windows) (R)
   B. Flutter
   C. React Native for mobile plus a separate web app
2. Online backend
   A. Firebase (R)
   B. Supabase
   C. My own server
3. Sensor connection
   A. Local Wi-Fi and cloud (R)
   B. Local Wi-Fi only
   C. Cloud only
   D. Bluetooth
4. AI assistant
   A. Cloud AI online, simple rules offline (R)
   B. Cloud AI only
   C. No AI in the first version
5. Payments
   A. Demo only (R for a project)
   B. Real UPI payments through a payment provider
6. Purpose
   A. College project demo
   B. Research paper prototype
   C. Real residents

## Answers (Phase 0)
1A, 2A, 3A, 4A, 5A (demo payments), 6 all of the above (demo first, research logging, safe design).
Extra: free Firebase plan (no Cloud Functions); alerts in-app and local plus physical alarm; AI via Firebase AI Logic.
Suggestions approved: 2, 3, 4, 5, 6, 8. Deferred: 1 (test core on real phones, done in Phase 6), 7.
Open hardware info (needed in Phase 5): board model, flow/flame/pressure/turbidity sensors, pins, firmware.
