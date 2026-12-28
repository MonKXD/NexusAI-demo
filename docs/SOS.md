# SOS button (Phase 20)

**Not a replacement for calling the emergency services.** In danger, call 100 (police), 101 (fire) or 102 (ambulance) first.

## How it works
- Home shows **SOS · Emergency** to residents and staff (not visitors, not the super admin).
- The SOS screen lists the numbers to call (tap to dial), then a big button: **hold 2 seconds**, then you have **10 seconds to cancel** before anything is sent.
- Sent: the society's **admin, facility manager and guard** get a notice in Alerts with your **name, flat and phone**. No location is sent with the alert itself (see Share location below). If Phone alerts (docs/PUSH.md) are set up, they also get a phone alert.
- It says **sent** as soon as the first of them has been told, names who has been told so far, and keeps trying the others (up to about 20 seconds). If one cannot be confirmed it says so and asks you to call them.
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

## Share location (Phase 29)

- After an SOS is **sent**, the SOS screen asks "Share your location?" every time. The alert never waits for this. **Skip** is the default.
- If you choose Share, the phone asks its own permission and finds your position. Only the society's admin, facility manager and guard can read it.
- Responders see a **Show location on map** link, "about N m accuracy" and how long ago, taken straight from the phone. If you did not share, they see "Location not shared. Call them."
- It is hidden after one hour (the same window as replies). You can tap **Stop sharing** to delete it at once.
- Opening the map is recorded in the Audit log ("Opened a shared SOS location"). The record is best effort, so a responder is never blocked from reaching the map in an emergency.
- Untested: GPS accuracy on real phones, indoor accuracy, and opening the link inside the Android, Windows and iOS app shells. Opening the map link sends the coordinates to the map provider (Google Maps).
- Hidden after an hour is not the same as erased: the saved position stays in the database until you tap Stop sharing or an admin clears old data.

## Wrong phone clock (Phase 33)
- The server decides which 2-minute slot an SOS belongs to. If the phone sends the wrong slot (a press that crosses a slot boundary, or a phone clock a little off), the app tries the neighbouring slot once before giving up. Pressing twice in the same slot is still refused.
- If both tries are refused, the "SOS was NOT sent" box also says the phone date or time may be wrong and asks the person to set them to automatic. The app cannot tell this apart from a second press, so the wording says "if you did not press SOS in the last 2 minutes".
- The retry uses a direct server request instead of the offline write queue, because a refused queued write blocked the second try. It needs internet, as SOS already did.
- **Untested:** real phones with wrong clocks, and slow networks. Only a clock up to about one slot off is fixed; a badly wrong clock still fails and shows the hint.
