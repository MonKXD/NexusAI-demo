# Contacts directory (Phase 22)

Doctors, hospitals, pharmacies, plumbers, electricians and repair people, added by the society.

- **Who sees it:** every active member of the society, **visitors included** (owner's choice). The super admin has no society, so no page.
- **Who edits:** the society admin and the facility manager. Each change is written to the Audit screen.
- **Where:** `/contacts` (Home quick link "Contacts", and a link under "Call now" on the SOS screen). Search by name, note or number, and filter by category. Tap a number to call.
- **Limits:** 100 contacts, name 40 letters, note 120 letters.
- **Separate from SOS:** the SOS list (Phase 20) stays short and urgent. This list does not send any alert.
- **Offline:** the list opens from the phone's saved copy after it has been opened once online. Edits made offline sync later.
- **Honest limit:** numbers are typed in by the society and are not verified by Nexus. The screen says so.
- Data lives at `societies/{sid}/usefulContacts/{id}` (not `contacts`, which holds residents' private phone numbers).
- Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).
