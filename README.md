# Nexus AI - Start From Scratch Kit (Windows)

This kit has no code, design or screenshots from any earlier version.
Claude Code creates everything new.

## Setup
1. Install Node.js (22.22 or newer), Git, Android Studio and Claude Code.
2. Unzip this folder, for example to C:\Projects\nexus-ai-starter
3. Open PowerShell inside that folder.
4. Run: git init
5. Run: claude

## First prompt
Copy "Prompt 0" from PROMPTS.md and paste it into Claude Code.
Then answer its multiple-choice questions.

## Files
| File | Purpose |
|---|---|
| CLAUDE.md | Your rules. Claude Code reads it automatically |
| REQUIREMENTS.md | Everything the app must have |
| QUESTIONS.md | Multiple-choice decisions to make |
| SUGGESTIONS.md | Optional ideas. Nothing is added without your yes |
| PLAN.md | Build phases and progress |
| PROMPTS.md | One prompt per phase |
| docs/SENSORS.md | Format for live sensor data |
| docs/OWNER-GUIDE.md | Plain-words guide: set-up, roles, what is real and what is demo |
| docs/IOS.md | iPhone/iPad app: free-route Mac steps and limits (never built yet) |
| docs/RELEASE.md | First-release checklist and known limits |
| docs/ERRORS.md | The private problem report: what is recorded, what is removed, how to copy it |
| docs/ACCESSIBILITY.md | Text size, keyboard, screen reader, colour: what works and what is untested |
| docs/LANGUAGES.md | Languages: what is translated, what is still English, drafts |
| docs/MAC.md | Mac app: get the .dmg, the Open Anyway steps, limits |
| docs/FIRE-BACKUP.md | Why Nexus AI is not a certified fire alarm, and what must back it up |
| docs/BACKUP.md | Simple, free data backup steps |
| tools/mock-esp32.mjs | Fake sensor board for testing without hardware |

## Test without hardware
    node tools/mock-esp32.mjs
Open http://localhost:8080/readings

    node tools/mock-esp32.mjs fire          (fire detected)
    node tools/mock-esp32.mjs disconnected  (sensors missing)

All mock data is marked "demo": true.
To reach it from a phone on the same Wi-Fi, use your laptop's IP address
instead of localhost and allow Node.js through Windows Firewall on private
networks.

## Run the app (Windows PowerShell, or macOS Terminal: same commands)
Install Node.js 22 (LTS) from nodejs.org once. Then, in the project folder:

    npm install
    npm run dev          (opens http://localhost:5173, uses a pretend local database)
    npm run typecheck
    npm test
    npm run test:rules   (database security rules; needs the Firebase emulator, runs on its own)
    npm run build

Start with docs/OWNER-GUIDE.md (plain-words setup, roles, what is demo) and docs/RELEASE.md (release checklist and known limits).
All the features in REQUIREMENTS.md are built except face sign-in and the AI assistant, which you deferred.

Browser end-to-end tests (extra, needs Chromium; `npx playwright install chromium` the first time):

    npm run e2e

Target platforms: Android, Windows and web first. A macOS app is a future item in PLAN.md.
