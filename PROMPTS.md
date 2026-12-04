# Prompts (paste one at a time)

## Prompt 0 - start
```text
Read CLAUDE.md, REQUIREMENTS.md, QUESTIONS.md, SUGGESTIONS.md, PLAN.md and docs/SENSORS.md. Build everything new. Ask me the questions in QUESTIONS.md, and any others you have, as multiple choice, a few at a time. Offer suggestions as multiple choice too. Then propose architecture, data model and screens. Don't write app code until I approve.
```

## Prompt 1 - design and skeleton
```text
Start Phase 1. Create three different original design samples and let me choose. Then build the project skeleton, theme and navigation for phone and laptop.
```

## Prompt 2 - sign in
```text
Start Phase 2: sign in, sign up, roles, admin approval and security rules, with tests showing each role is restricted.
```

## Prompt 3 - core screens
```text
Start Phase 3: resident dashboard, complaints and notifications.
```

## Prompt 4 - offline
```text
Start Phase 4: store data on the device and sync on reconnect. Tell me how you handle conflicting edits, and how to test in airplane mode.
```

## Prompt 5 - sensors
```text
Start Phase 5. First confirm my board, sensors and pins. Follow docs/SENSORS.md. Test with tools/mock-esp32.mjs, then guide me to connect real sensors one at a time. Include safety warnings for mains voltage wiring.
```

## Prompt 6 - Android
```text
Start Phase 6: add Android, build a debug APK, and guide me to install and test it on two phones, including local sensor access.
```

## Prompt 7 - Windows
```text
Start Phase 7: package the Windows installer and tell me how to test it.
```

## Prompts 8 to 11 - features
```text
Start Phase [number]. List its features from REQUIREMENTS.md, ask me about each as multiple choice, then build them one at a time. Mark simulated parts as demo.
```

## Prompt 12 - finish and release
```text
Start Phase 12: check every item in REQUIREMENTS.md, report what works, what is demo and what is untested, and write README, TESTING and a demo script.
```

## Prompt 13 - iOS (after release)
```text
Start Phase 13. Check current iOS build options and costs for a Windows user and ask me to choose.
```

## When something breaks
```text
This failed. What I did: [steps]. What I expected: [result]. What happened: [exact error or screenshot]. Find the cause and explain it before fixing.
```

