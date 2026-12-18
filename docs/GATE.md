# Gate control and motion watch (Phase 10b)

## What works today
- **Gate screen** (guard's Gate tab; admin and facility manager under Home). A guard or the admin taps Open or Close. Every command writes a log row (who, which gate, when) in the same all-or-nothing step, and the security rules refuse a command without its log row.
- **DEMO gates.** A new gate is a DEMO gate: nothing physical moves and the screen says so everywhere (chip, status, log). The admin links a real board by typing the board id from the Devices screen. Going back to demo is one tap.
- **Visitor pass at the gate** (guard only). Scan or type the pass code. A valid pass can be let in with one tap: the entry is counted, the visit is logged and the gate opens, all together. A refused pass is logged automatically.
- **Online only.** A gate command never waits in a queue and runs later. With no connection the app says the gate was NOT touched.
- **Motion watch** (on a camera's live view, off by default). A simple check of how much the picture changes, once a second. It is **not AI**. Shadows, light changes and wind can set it off. It works only while someone has that camera open on a screen. It shows a message on screen and notifies the admin and facility manager, at most once an hour.

## How a real gate board will work (NOT built into the firmware yet)
The app only writes a command; the board moves the gate and reports back. Same login as the sensor board (its own device account, see FIREBASE-SETUP.md).

1. Find the gate: Firestore query on `societies/{society}/gates` where `boardId == <board uid>`.
2. If `command` is `"open"` or `"close"`: move the gate.
3. Report with one write: set `state` to `"open"` or `"closed"`, `stateAt` to the server request time, and `command` to `""`. The rules refuse anything else from a board.
4. Poll every few seconds (a listen stream is also possible).

`e2e/gate-board.ts` is a working pretend board that does exactly this against the emulator, with the real security rules. Use it as the reference when writing the firmware. The real gate relay, its power, a safety stop and a manual override are the owner's hardware work and must be done by a qualified person. **A gate can hurt people: never rely on this app alone.**

## Not tested
Real gate hardware, firmware for it, real phones, real networks, push notifications, and motion watch on a real camera outdoors.
