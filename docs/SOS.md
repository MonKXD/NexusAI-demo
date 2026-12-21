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
- Nobody is paged unless a staff app is open or Phone alerts reach them. A reply (below) only proves that someone tapped "I'm on it", not that help has arrived.
- Anyone signed in (not a visitor) can press it, so a prank is possible. The notice shows who pressed it.
- The screen text is translated (Phase 27, machine drafts). The reply text added in Phase 28 is English only for now.
- Untested: real phones, real calling, real responders, phone alerts end to end.

## Replies: "I'm on it" (Phase 28)
- The **admin, facility manager and guard** who got the SOS see **I'm on it** under it in Alerts. They also see who else is on it.
- Tapping it tells the person who pressed SOS: the SOS screen shows **Help is on the way** with each name and role, and a notice (plus a phone alert, if Phone alerts are on for them) says "<name> (<role>) is on it".
- **Mark resolved** says it is dealt with; the sender sees "Marked resolved by <name>". **Take back** removes your reply.
- Replies can be given for one hour after the SOS. Only a person whose role was really sent that SOS can reply (the rules check the SOS notice exists).
- Each reply is recorded on the Audit screen (who, when).
- Limits: "on it" is a tap, not proof of arrival. If every staff app is closed, nobody sees the SOS to reply. The sender sees replies only while the app is open; a phone alert needs Phone alerts turned on. Untested on real phones.
