# Home page proposal: one shared layout, five role versions

Status: PROPOSAL ONLY. Nothing here is built. Every card uses real data that exists today,
or says "--" / "Sensor offline" / "Coming in Phase N". Nothing is invented.

## Shared layout (same on every role)
```
+----------------------------------------------+
| [Today's briefing . date]                    |   1. Header: greeting + role + place
| Namaste, Name                                |
| role . society . flat                        |
+----------------------------------------------+
| Live status   [Live . Wi-Fi] [DEMO]          |   2. Live status (fire, power, water)
| Fire        Power        Water tank          |
+----------------------------------------------+
| What you need to know today                  |   3. Four insight cards (role specific)
| [card 1] [card 2] [card 3] [card 4]          |
+----------------------------------------------+
| Quick actions   [a] [b] [c]                  |   4. Quick actions (role specific)
+----------------------------------------------+
| Panel 1 (role specific)                      |   5. Two work panels (role specific)
| Panel 2 (role specific)                      |
+----------------------------------------------+
```
Phone: one column. Laptop: header, live status and insights across; panels side by side.

## Role versions
| Role | Insight cards (4) | Quick actions | Panels |
|---|---|---|---|
| Resident (built) | Fire status, Water tank, Open complaints, Unread notices | New complaint, Read notices, Live sensors | My complaints, Latest notices |
| Visitor | Fire status, Water tank, Unread notices, Pending approval note | Read notices, Live sensors | Latest notices (no complaints) |
| Accountant | Fire status, Unread notices, Open complaints (read), Bills (Coming in a later phase) | Read notices, Live sensors | Latest notices |
| Society admin | Fire status, Water tank, Open complaints, Pending approvals | Approve people, Post notice, All complaints | Complaints needing attention, Pending approvals |
| Super admin | Societies count, Pending role requests, Sensors online (societies with a live device), Fire alerts now | Add society, Approve requests, Alerts | Societies list, Requests waiting |
| Guard / Facility / Maintenance | Fire status, Water tank, Assigned open tasks, Unread notices | Tasks, Plant status, Alerts | My tasks, Latest notices |

Rules for every role: fire shows "No fire detected" only with a current reading; stale data
says "Sensor offline"; DEMO data is labelled; later-phase items show "Coming in Phase N", never fake numbers.

## Open choices (asked as multiple choice)
1. Visitor and accountant Homes: keep light as above, or add more cards later.
2. Admin: put pending approvals first or complaints first.
3. Super admin: society-level sensors summary now, or wait for Phase 9.
4. Guard / Facility / Maintenance: Plant and Tasks tabs stay; Home is added as a first tab or merged.
