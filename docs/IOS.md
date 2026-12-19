# iPhone and iPad app (Phase 13)

The iOS app is the same web app inside an iOS shell (Capacitor), so there is one codebase.
**It has never been built or run, not even in the Xcode simulator.** It was generated on Linux, where Xcode does not exist.
This is the free route you chose: your own MacBook, Xcode and a free Apple ID. No paid account, no GitHub macOS runner.

## What the free route means (please read)
- You can run the app on the **Xcode simulator** and on **your own iPhone** (cable). No Apple Developer account fee.
- With a free Apple ID the app on your phone **stops opening after 7 days**. You plug in and press Run again. This is Apple's rule.
- You **cannot** use TestFlight or the App Store, and cannot send the app to other people's iPhones. That needs the paid Apple Developer Program ($99 a year). Nothing here prevents adding it later.
- App id: `app.nexusai.society` (placeholder, same as Android). With a free Apple ID you may have to change it to something unique, such as `app.nexusai.yourname`: in Xcode, click the App target > Signing & Capabilities > Bundle Identifier.

## Steps on your MacBook
1. Install **Xcode** from the Mac App Store (large download) and open it once to accept the licence.
2. In Terminal, in the project folder: `npm install`
3. Make sure `.env.local` holds your four Firebase values (see `docs/FIREBASE-SETUP.md`).
4. Run: `npm run ios:sync`  (builds the web app and copies it into the iOS project)
5. Open the project: `npx cap open ios`  (or open `ios/App/App.xcodeproj` in Xcode)
6. In Xcode: click **App** (blue icon, top left) > **Signing & Capabilities** > tick **Automatically manage signing** > Team: choose your Apple ID (**Add an Account** if it is empty).
7. Pick a target at the top: an iPhone simulator, or your iPhone on a cable (on the phone: Settings > Privacy & Security > **Developer Mode** on, then restart).
8. Press **Run** (the play button). The first time on your own phone: Settings > General > VPN & Device Management > trust your Apple ID.
There is no CocoaPods step: the project uses Swift Package Manager, which Xcode handles itself.

## What was set up
- **Permission texts** iOS requires (`ios/App/App/Info.plist`): camera (QR scan, camera pairing, motion watch), photo picker, and local network (to read the ESP32). iOS shows each as a one-time question.
- **Plain http only on the local network** (`NSAllowsLocalNetworking`), not everywhere. The app never asks for the microphone, location, contacts or background running.
- Unit tests check these settings (`src/ios/config.test.ts`).

## Known iOS limits
- **Fire alarm:** a sleeping or locked iPhone, or an app iOS has stopped, **cannot** sound the alarm. The native iPhone app has no push. Phone alerts (docs/PUSH.md) work only in Safari after Add to Home Screen. Keep a real, certified fire alarm.
- **Voice commands:** iOS web views often do not offer speech recognition. If not, the Voice button says so and nothing else happens.
- **Local ESP32 reading:** iOS may still block `http://192.168.4.1/readings` from the app page. If so, readings still arrive through the cloud. Not tested.
- **Cameras and QR scan:** need the permission above and, on iOS, work only in the foreground. A phone used as a camera must stay open, on power, with the screen on.
- **3D view:** heavier on older iPhones. The Light mode switch is there to help.
- Share and photo picking behave differently from Android and are untested.

## Not tested at all
Building in Xcode, the simulator, a real iPhone or iPad, signing, every permission prompt, local-network reading, camera, QR scan, Share, photo picking, voice, the 3D view, offline use and the 7-day expiry. Treat the first Xcode build as a test: if it fails, send me the red error text.
