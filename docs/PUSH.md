# Phone alerts (Phase 19): set-up guide

**Status: built, NOT tested on real phones or a real sender.** Free. No card needed.

## What you get
When a fire, leak, power, board-offline, complaint, assignment or payment-reminder notice is created, people who turned on **More > Phone alerts** get a phone notification even if Nexus AI is closed.

## What it cannot do (please read)
- The free Firebase plan has no server that watches the database. So a **Nexus AI app that is open** (on someone's phone or computer) must see the problem and ask the sender. If every app is closed, **nothing is sent**.
- **Fire** is raised only by the **admin, facility manager or guard** app, and only from a live reading from a real board. Demo readings never send anything. It is **not a certified fire alarm**. Keep a real one.
- Works in **Chrome or Edge** (Android, Windows, Mac) and in **Safari on iPhone only after Add to Home Screen** (iOS 16.4 or newer). It does **not** work inside the installed Android, Windows or Mac apps yet.
- Phone battery savers and bad networks can delay or drop a message.
- One person can turn it on for several devices.

## One-time set-up (Windows, about 15 minutes)
1. Make a free account at cloudflare.com (no card).
2. Open **PowerShell** in the project folder and make the two keys:
   ```bash
   node tools/make-vapid.mjs
   ```
   Keep that window open. The **public** key is safe to share. The **private** key is a secret: never put it in git, chat or the app.
3. Open `push-worker/wrangler.toml` and fill in your Firebase project id, the public key and your email.
4. Sign in to Cloudflare from the command line, then add the private key as a secret (paste it when asked):
   ```bash
   npx wrangler login
   ```
   ```bash
   npx wrangler secret put VAPID_PRIVATE --config push-worker/wrangler.toml
   ```
5. Publish the sender and note the address it prints (it ends in `workers.dev`):
   ```bash
   npx wrangler deploy --config push-worker/wrangler.toml
   ```
6. Tell the app the two **public** values. In `.env.local` (or as GitHub secrets for the builds):
   - `VITE_PUSH_WORKER_URL` = the `https://...workers.dev` address
   - `VITE_VAPID_PUBLIC_KEY` = the public key
7. Publish the new Firestore rules (`firestore.rules`), then rebuild the web app.
8. On a phone: open the web app in Chrome, **More > Phone alerts > Turn on phone alerts**, allow notifications, then **Show a test alert on this device**.

## Safety and privacy
- The sender never stores anything and holds only the private key. It reads the notice using **the caller's own sign-in**, so Firestore rules decide what it may see. It only sends notices written in the last 5 minutes by that caller.
- Devices are saved in `societies/{id}/pushSubs`, readable by active members of the same society (a stored address is useless without your private key).
- A resident's app can raise water or power alerts (as before) and so can ask for a push for them. A resident cannot raise a fire push.
- The free Cloudflare plan allows 50 outgoing calls per request; the app sends in pieces of 40 devices.

## Untested
Real sender deploy, real push services (Google, Apple, Microsoft), real phones, iPhone Add to Home Screen, battery savers, and large societies. The message encryption was checked against an independent library (`http_ece`) and by unit tests; the sender logic by unit tests with a fake Firestore.
