# Notice board with expiry (Phase 24)

Notices from the society admin or facility manager, shown on Home and on `/notices`.

- **Post / edit:** admin and facility manager. **Delete:** admin only. "End now" hides a notice at once without deleting it.
- **Dates:** a notice shows from its first day to its last day (both included, by the date on the viewer's own device). After that it leaves Home and the board. Managers still see it under **Ended**, and under **Coming up** before it starts. Nothing is deleted automatically (the free plan has no server job).
- **Who sees it:** Everyone, or one role (residents, guards, facility managers, accountants, maintenance, admins, visitors). Visitors can see notices meant for everyone or for visitors.
- **Pinned** notices come first, then **Urgent** ones (red label), then newest.
- **Phone alert:** a box, on by default, sends the Phase 19 phone alert to the chosen roles and adds an entry in their Alerts tab. Alerts go out from an open app; see `docs/PUSH.md` for what that means. Editing a notice later does not alert again.
- **Honest limits:** expiry uses the viewer's device date, so a phone with a wrong clock shows notices on the wrong days. Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).
- Data: `societies/{sid}/notices/{id}`; alerts are `notifications` of type `societyNotice`.
