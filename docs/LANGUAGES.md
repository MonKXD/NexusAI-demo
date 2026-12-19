# Languages (Phase 15a)

## What works now
English, Hindi (हिन्दी), Gujarati (ગુજરાતી) and Marathi (मराठी), on: the menu names and role names, the sign-in page, the More screen and the Alerts screen headings.
Tap the globe button in the top corner of any screen (also on sign-in). It is remembered on that device.

## What is still English
- Every other screen (Home cards, complaints, payments, water, gates, 3D view, and so on). They are done in Phase 15b.
- **The fire status words and the fire alarm screen stay in English** until a native speaker has checked a safety translation. A wrong word here could mislead people in an emergency.
- Words like Wi-Fi, UPI and ESP32 stay in English by design.
- The other 8 languages (Tamil, Telugu, Kannada, Malayalam, Bengali, Punjabi, Odia, Urdu) come in Phase 15c. Urdu needs a right-to-left layout, which is ready in the code (each language says its direction).

## Honest limits
- **All translations are machine-written drafts.** The language list shows "(draft)". Ask a native speaker in your society to read them before real use, then mark that language as reviewed.
- Anything missing falls back to English, so no screen is ever blank.
- Names and notices written by people (complaints, notices) are not translated.
- Not tried on real phones or with real screen readers. Long Indian-script words may wrap differently on small phones.

## Adding or fixing a word (for a helper)
Each language is one small file in `src/i18n/` (`hi.ts`, `gu.ts`, `mr.ts`). The left side is the exact English text, the right side is the translation. A unit test checks that all languages have the same phrases.

## Phase 15b update
- Almost every screen now passes its text through the translator: Home, complaints, sign-up, visitors, amenities, parking, payments, society, water, electricity, devices, cameras, gates, 3D view, reports and audit.
- About 530 short labels, buttons and messages are translated to Hindi, Gujarati and Marathi. **Longer sentences, help paragraphs and a few messages are still English** (they fall back to English, so nothing is blank). Those come in a later slice.
- Sentences with names or numbers are built from small pieces, so in a few places the word order may look odd in the translated language. A native speaker should tell me which ones to fix.
- Still English on purpose: the fire alarm screen and fire status words, the voice commands, the welcome tour, audit action names, and anything people type themselves.
- Not translated yet: the 3D labels drawn inside the picture, dates and money formats.

## Phase 15c-1 update: 12 languages on the core screens
- Added Tamil (தமிழ்), Telugu (తెలుగు), Kannada (ಕನ್ನಡ), Malayalam (മലയാളം), Bengali (বাংলা), Punjabi (ਪੰਜਾਬੀ), Odia (ଓଡ଼ିଆ) and Urdu (اردو).
- These eight cover only the core screens for now: menu and role names, sign-in, More and the Alerts headings (49 phrases). Every other screen is English in these eight until the next slice (15c-2).
- Urdu flips the page right to left (side menu, globe and text direction). The 3D view keeps its own left-to-right layout. Only the core screens were checked in right-to-left.
- All are machine drafts, shown as "(draft)". Ask a native speaker to check them.
- Long help sentences are still English in every language.

## Phase 15c-2 update: Tamil, Telugu, Kannada, Malayalam on every screen
- These four now have about 470 screen phrases, the same set as Hindi, Gujarati and Marathi (files `src/i18n/south1.ts` to `south3.ts`).
- Long sentences (the sensor connection help, the Demo role note and the "Something went wrong" screen) are translated in all seven screen languages (`src/i18n/long.ts`).
- Still English on purpose: the fire alarm screen and fire status wording, voice commands, the welcome tour, audit action names, and the longer Alerts-screen fire notes. Safety wording is not machine translated.
- Bengali, Punjabi, Odia and Urdu still have only the core screens. They come in the next slice (15c-3).
- All of it is machine written and needs a native speaker to check. Anything missing shows in English, never blank.

## Phase 15c-3 update: Bengali, Punjabi, Odia, Urdu on every screen
- These four now have the same screen phrases as the other eight (files `src/i18n/east1.ts` to `east3.ts`), plus the long sentences in `long.ts`. All 12 languages now cover every screen.
- Urdu reads right to left. Only the main screens were looked at in that direction; check the rest on a real phone.
- Still English on purpose: the fire alarm screen and fire status wording, voice commands, the welcome tour, audit action names, and the longer Alerts-screen fire notes.
- All of it is machine written and needs a native speaker to check. Anything missing shows in English, never blank.
