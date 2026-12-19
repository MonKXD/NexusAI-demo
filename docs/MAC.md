# Mac app (Phase 14)

The Mac app is the same Electron shell as the Windows app, so there is one codebase.
**Not yet built into a .dmg, installed or run on a real Mac.**

## What it does
- Same as Windows: opens the app from files inside it, then uses the internet for sign-in and cloud data.
- **Closing the window hides it to the menu bar (top-right icons).** Sensors keep being read. A real fire reading brings the window forward. To really stop it: menu bar icon > "Quit (stops watching)".
- The menu has "Start at login" (off by default). Clicking the Dock icon brings the window back.
- Local Wi-Fi sensors work the same way as on Windows (local addresses only, plain http).
- **This is not a certified fire alarm.** A sleeping or shut-down Mac cannot sound it.

## Get the app (GitHub builds it, free)
1. Add the four `VITE_FIREBASE_*` GitHub secrets (see docs/ANDROID.md).
2. GitHub > Actions > "Build Mac app (test version)" > Run workflow. Wait about 10 minutes.
3. Download `nexus-ai-mac-dmg`, unzip it, open `NexusAI-x.y.z-mac.dmg`, drag Nexus AI into Applications.
It works on Apple-chip and Intel Macs (one universal build).

## The "can't be opened" warning
The app is **not signed or notarized** (that needs a paid Apple account, which you chose not to buy).
1. Try to open it once. macOS says it cannot verify the app.
2. Open **System Settings > Privacy & Security**, scroll down, click **Open Anyway** next to Nexus AI, then confirm.
If macOS says the app is "damaged", open Terminal and run:
```bash
xattr -cr "/Applications/Nexus AI.app"
```

## Build it yourself on the MacBook (optional)
```bash
npm install
npm run desktop:pack:mac
```
The .dmg appears in the `release` folder. Needs `.env.local` with your Firebase values.

## Not tested yet
The .dmg build itself (it runs on GitHub), installing, the Gatekeeper steps, the menu bar icon in light and dark
mode, notification permission, Start at login, Dock behaviour, sleep, and universal (Apple chip + Intel) running.
Only the shared shell was smoke-tested, on Linux.
