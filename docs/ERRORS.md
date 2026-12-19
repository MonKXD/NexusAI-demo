# Problem report (Phase 17)

When something breaks, Nexus AI writes a short note to a **private log on that device**. Nothing is sent anywhere. It costs nothing and needs no server.

## What is recorded
- Page errors, unhandled promise problems, and screens that crash (the app shows "Something went wrong" with a Reload button instead of a blank page).
- For each: time, kind, a short message, the file name and line, and a repeat count. The last 50 are kept. The same problem repeating is counted, not listed again.

## What is removed before saving
Email addresses, phone-like numbers, long id or token strings, and everything after `?` or `#` in a link. No names, no sensor data, no account details.

## How to use it
Open **More > Problem report**. Press **Copy report** and send the text to whoever helps with the app (it also holds the app version and device type). **Clear** empties it.

## Limits (honest)
- It only knows about problems on that device while the app was open; the owner does not see other people's problems unless they copy and send them.
- The fire alarm screen has its own wording and is not changed.
- Source lines are from the built app, so they point at built file names, not original source.
