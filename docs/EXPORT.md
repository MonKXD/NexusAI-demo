# Export data (Phase 23)

A copy of the society's records as CSV files, for safekeeping (the free Firebase plan has no automatic backup). **There is no restore feature.**

| File | Who | What |
|---|---|---|
| People | admin | name, flat, role (no phone numbers or emails) |
| Bills and payments | admin, accountant | every bill with status and payment reference |
| Complaints | admin | type, status, flat, who filed, who is assigned, details |
| Helpers | admin | name, type, flat, added by, active (no pass codes) |
| Helper gate log | admin | latest 2000 entries and refusals |

- Open from Home: "Export data" (admin) or "Export bills" (accountant). Each button builds the file on the phone or laptop and saves it.
- Opens in Excel and Google Sheets. The file starts with a byte-order mark so Hindi, Gujarati and other names show correctly.
- Cells that start with `=`, `+`, `-` or `@` get a leading `'` so Excel never runs them as formulas.
- Each export writes a row on the Audit screen ("Saved data to a file").
- Needs the internet (it reads the live records). The files hold private information: keep them safe.
- **Untested:** the download in the Android, iOS and Windows app shells (the browser works); very large societies; Excel itself.
- Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).
