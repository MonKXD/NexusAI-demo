# Connect Nexus AI to your real Firebase project (do this when you are ready)

Until you do this, the app runs against a **local emulator** (fake accounts, nothing real). You need a Google account. The free "Spark" plan is enough. No card is needed.

## 1. Create the project
1. Open https://console.firebase.google.com and click **Add project**. Name it, for example, `nexus-ai`. Turn Google Analytics off for now.
2. In the left menu choose **Build > Authentication > Get started > Email/Password > Enable > Save**.
3. Choose **Build > Firestore Database > Create database**. Pick a location near you (for India, `asia-south1`). Choose **Production mode**.
4. Click the **gear icon > Project settings > General > Your apps > the web icon `</>`**. Name the app `nexus-web` and click Register. Do not tick Hosting yet.
5. You will see a block called `firebaseConfig`. These are **public** settings, not passwords.

## 2. Paste the public settings (Windows PowerShell, in the project folder)
```powershell
copy .env.example .env.local
notepad .env.local
```
Fill in `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` from `firebaseConfig`. Leave `VITE_USE_EMULATOR=false`. `.env.local` is never committed to git.

## 3. Publish the security rules
Copy the whole text of `firestore.rules` into **Firestore Database > Rules > Publish**. (Later we can do this with one command.)

## 4. Make yourself the first super admin (by hand, once)
1. Run the app and **sign up** with your own email. The sign-up list will be empty at first, so add one society by hand: in **Firestore Database > Start collection**, collection ID `societies`, any document ID, field `name` (string) = your society's name. Then sign up, choosing it.
2. In the console open **Firestore Database > users**, find your document (the email matches).
3. Edit the fields: `role` = `superAdmin` and `status` = `active`. Save.
4. Reload the app. You now see the super admin dashboard.

## 5. Add more societies and approve people
Use the **Societies** tab to add societies. Use **Requests** to approve people and confirm their role. Everyone else signs up in the app.

## 6. Forgot-password emails
Firebase sends these for you. In **Authentication > Templates** you can change the wording. Emails may land in spam at first.

Never put a service-account key, an admin password or any secret in this project.

## Sensor device account (Phase 5)
1. Console > Authentication > add a user for the board (email + long password).
2. Console > Firestore > `users/<that uid>`: role `device`, status `active`, societyId `<society id>`.
3. Put the same email, password and society id in the firmware's `secrets.h` (never in git).
