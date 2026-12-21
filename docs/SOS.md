# SOS button (Phase 20)

**Not a replacement for calling the emergency services.** In danger, call 100 (police), 101 (fire) or 102 (ambulance) first.

## How it works
- Home shows **SOS · Emergency** to residents and staff (not visitors, not the super admin).
- The SOS screen lists the numbers to call (tap to dial), then a big button: **hold 2 seconds**, then you have **10 seconds to cancel** before anything is sent.
- Sent: the society's **admin, facility manager and guard** get a notice in Alerts with your **name, flat and phone**. No location is collected. If Phone alerts (docs/PUSH.md) are set up, they also get a phone alert.
- You can send one per 2 minutes. A second press inside that time says "SOS was NOT sent".
- With no internet it is **not queued** (a late SOS is worse than none). It says NOT sent and tells you to call.
- The admin adds up to 8 society numbers (guard room, hospital) on the same screen. They are kept on the device for offline viewing.

## Limits (please read)
- Nobody is paged unless a staff app is open or Phone alerts reach them. There is no confirmation that anyone read it.
- Anyone signed in (not a visitor) can press it, so a prank is possible. The notice shows who pressed it.
- The screen text is English only for now (Phase 27 adds translations).
- Untested: real phones, real calling, real responders, phone alerts end to end.
