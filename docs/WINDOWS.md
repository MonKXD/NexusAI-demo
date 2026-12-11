# Windows app (Phase 7)

The Windows app is the same web app inside an Electron window, so there is one codebase.
**Not yet installed or run on a real Windows computer.** The shell was smoke-tested on Linux only.

## What it does
- Opens the app from files inside the installer (no website needed to start it), then uses the internet for sign-in and cloud data.
- **Closing the window hides it to the tray (bottom-right icons).** The app keeps polling sensors. If a real fire reading arrives while hidden, the window comes forward and the alarm shows. To really stop it: tray icon > "Quit (stops watching)".
- Tray menu has "Start with Windows" (off by default).
- Local Wi-Fi sensors: the app reads the board from any local-network address (192.168.x.x, 10.x.x.x, 172.16-31.x.x), over plain http, and never from the internet. Set the address in More, e.g. `http://192.168.4.1/readings`.
- **This is not a certified fire alarm.** A sleeping or shut-down computer cannot sound it.

## Get the installer (GitHub builds it, no installs needed)
1. Add the four `VITE_FIREBASE_*` GitHub secrets (same ones as for Android, see docs/ANDROID.md).
2. GitHub > Actions > "Build Windows installer (test version)" > Run workflow. Wait about 5 minutes.
3. Open the finished run, download `nexus-ai-windows-installer`, unzip it, double-click `NexusAI-Setup-x.y.z.exe`.

## The "Windows protected your PC" warning
The installer is **not code-signed** (signing costs money every year), so SmartScreen warns on first run.
Click **More info**, then **Run anyway**. This is normal for unsigned test builds. Signing can be added before a public release.

## Run it on a computer with Node.js (optional, for testing changes)
```bash
npm install
npm run desktop:dev
```
Needs `.env.local` with your Firebase values (see `.env.example`).

## Checks that exist
`npm run test:desktop` starts the real shell (on Linux under xvfb) with a pretend ESP32 and checks: the app opens,
the page only gets the small bridge (no Node), local-network reads work, internet and file addresses are refused,
path tricks do not escape the app folder, and closing hides the window instead of quitting.

## Not tested yet
Installing on real Windows, the tray icon and balloon, "Start with Windows", the SmartScreen steps, the
installer build itself (it runs on GitHub), alarm sound through real speakers, updating to a newer version.
