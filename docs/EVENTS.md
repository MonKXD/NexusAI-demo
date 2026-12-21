# Events calendar (Phase 25)

Festivals, meetings, maintenance days and sports for the society, at `/events` (Home shows the next two).

- **Add / edit:** admin and facility manager. **Delete:** admin only. Fields: title, type, date, start and end time, place, details, optional number of places.
- **Who sees it:** every active member, visitors included. **Who can reply:** everyone except visitors.
- **Going / Not going:** people see only the count (and places left; the button turns into "Full" at the limit). Managers can open **Who is coming** to see names and flats.
- The count lives on the event and changes by exactly one in the same write as the reply; the security rules check both sides, so it cannot drift and a limited event cannot be overbooked, even with two phones at once.
- **List and Month views.** In Month, tap a day to see only that day's events.
- **Add to calendar:** downloads a `.ics` file (clock times, no time zone, so it lands at the same time wherever it is opened).
- **Phone alert** (box on by default) goes to residents, staff and admins when an event is added (Phase 19; needs an open app, see `docs/PUSH.md`).
- Events end at their end time and then move to "Past events" (managers only). Nothing is deleted automatically.
- **Limits:** deleting an event leaves its reply records behind (invisible to residents; a clean-up needs a server job). The `.ics` download is untested inside the Android, iOS and Windows app shells. Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).
- **Rules budget:** Firestore stops at 1000 expressions per request. The notifications rules now test the notice `type` first in each block so unrelated blocks cost almost nothing. New notice types should keep that order, or go in their own collection.
