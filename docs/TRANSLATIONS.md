# Translations (Phase 27)

The screens added in Phases 19 to 26 (Phone alerts card, SOS, Helpers, Contacts, Export, Notice board, Events, Move in / move out) are now translated into all 11 other languages: Hindi, Gujarati, Marathi, Tamil, Telugu, Kannada, Malayalam, Bengali, Punjabi, Odia and Urdu.

## Honest status
All of it is a **machine-written draft**. No native speaker has checked it. Every language except English stays marked `reviewed: false` in `src/i18n/languages.ts`. The owner chose to keep this as it is: no label in the language list.

Please ask a native speaker to check at least these before relying on them:
- the SOS screen and its warnings (wrong words here could matter in a real emergency),
- the Phone alerts text and "Not a certified fire alarm",
- the move-out dues step and the Export privacy warning.

## Where the words live
`src/i18n/p27a.ts` to `p27f.ts`. Each row is `[English, hi, gu, mr, ta, te, kn, ml, bn, pa, or, ur]`. Words like SOS, CSV, Excel and product names stay in English. `{n}` placeholders are kept.

## How new screens stay covered
`src/i18n/i18n.test.ts` fails if a phrase in these eight screens (or a label, hint or form message they look up by variable) has no translation in any language, if a row has an empty cell, or if a `{placeholder}` goes missing. Add new rows to a new `p27*.ts`-style file and list it in `I18nProvider.tsx`.

## Not done
- Notice text typed by people (notice titles, event names, contact names) is never translated: it shows as typed.
- Phone alert messages (the push text) are built in English when sent.
- The sentence pieces joined in code (for example "1 of 4 steps done") use a plain "/" for "of", so word order stays right in every language.
- Text fit on real phones and right-to-left layout beyond the main screens are untested.

## Phase 32: SOS replies, SOS location, helper photo, monthly attendance
- The on-screen text added in Phases 28 to 31 is translated into the 11 non-English languages (machine drafts, same as Phase 27; all stay "unreviewed"). Rows are in `src/i18n/p32a.ts` and `p32b.ts`.
- Distances and times ("about 25 m", "3 min ago") are translated with numbers filled in. Month names in the attendance picker follow the app language.
- A unit test fails if any new on-screen phrase has no translation in any language.
- **Not translated:** the CSV and PDF files (they stay English; the PDF font cannot draw most Indian scripts), the text of the audit log rows, and the words of the phone alerts written into other people's notices (for example "is on it"), which are saved once in the sender's language-neutral English.
- Please ask native speakers to review these drafts, SOS wording first.
