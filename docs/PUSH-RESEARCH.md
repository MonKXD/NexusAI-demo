# Phase 19 research: push notifications

Owner chose route D (Web Push + free Cloudflare Worker), triggered by open apps, for fire, tank/water/power, complaints and payment notices. Built: see docs/PUSH.md. The text below is the original research.

Goal: an alert (fire, SOS, gate, complaint) reaches a phone **when the app is closed**, at no cost.

## Why it is hard on the free plan
Push needs something that runs on a server and sends the message when an event happens. Firebase's free plan (Spark) has no server code that reacts to database changes. Firebase Cloud Messaging (FCM) itself is free, but a trusted sender is still needed. (Firebase pricing: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans. Whether Cloud Functions can run without a billing account was not confirmed here; check the page before relying on this.)

## Routes
| Route | Closed-app alert | Cost | Works on | Owner effort | Main limit |
|---|---|---|---|---|---|
| A. Stay as now (alerts only while app is open) | No | Free | All | None | Not a closed-app alert |
| B. Telegram bot (or similar chat app) | Yes, via the chat app | Free | Android, iPhone, Windows, Mac | Create a bot (5 min); users join a group | Needs a small free sender (see D); users must install Telegram; not inside Nexus AI |
| C. ntfy.sh topic | Yes, via the ntfy app | Free | Android, iPhone, Windows (browser) | Pick a secret topic | Public service; the topic name acts like a password; also needs a sender |
| D. Web Push (VAPID) + free Cloudflare Worker as sender | Yes, inside Nexus AI | Free tiers (to be confirmed) | Android Chrome, Windows, Mac. iPhone only after "Add to Home Screen" on iOS 16.4+ (https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados) | Create a free Cloudflare account; keep one private key as a Worker secret | An event still needs a trigger (below); web push is not available in the Capacitor/Electron shells without extra work |
| E. FCM in the Android app (Capacitor) | Yes | Free | Android only | Firebase setup, one JSON file | iPhone needs a paid Apple developer account, which you ruled out |
| F. Upgrade Firebase to the pay-as-you-go plan and use Cloud Functions | Yes, most reliable | Usually near zero at society size, but a card is needed | All | Add a card, set a budget alert | Conflicts with "no investments" |

## The trigger problem (applies to B, C, D)
Free plan, so no code reacts to a Firestore change. Options: (1) the ESP32 calls the sender directly when it sees fire (fast, but the firmware must be changed and the sender URL is in the board); (2) any open admin or guard app calls the sender (not reliable if all are closed); (3) a scheduled check every few minutes (delays up to 5 min, not suitable for fire).

## Safety note
Whatever route is chosen, a push message can be delayed or dropped by the phone's battery saver or the network. It does not replace a certified fire alarm.

## Recommendation
D for Android, Windows and Mac, with the ESP32 calling the sender for fire and SOS. Start with Android and Windows; iPhone works only as a home-screen web app. Keep A as the fallback. Confirm the Cloudflare free limits before building.

## Not verified here
Cloudflare Workers and ntfy.sh free-tier limits, Telegram terms, and whether Cloud Functions need billing today were not checked. Nothing was run on real phones.
