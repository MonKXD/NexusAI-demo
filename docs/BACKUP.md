# Backing up your data (plain words)

Nexus AI keeps its data in Firebase (Firestore). The free plan does not back it up for you, so do it yourself.

## What a backup is for
Someone deletes data by mistake, or a bad update damages it. A backup lets you get the old data back.

## Easy weekly export from the Firebase console
1. Open https://console.firebase.google.com on your Windows laptop and choose your project.
2. Go to **Build > Firestore Database > Data**.
3. Free (Spark) plan note: the one-click "Export" button needs the paid Blaze plan. Because you do not want to spend money, use the manual way below.

## Manual way (free)
1. In the app, as the accountant or admin, use **Analytics** and the invoice screens to make the PDF/CSV reports you need and save them in a folder named with the date (for example `backup-2026-12-19`).
2. In the Firebase console, open **Firestore Database > Data** and take screenshots of the main collections (people, flats, bills) when something big changes.
3. Keep the folder on a second place, such as a pen drive or your Google Drive.

## When money is not a problem later
Switch to the Blaze plan, then use **Firestore > Import/Export** or `gcloud firestore export` to a Cloud Storage bucket each week. Ask for help and I will write the exact steps.

## Honest limits
- The manual backup is not complete: it cannot restore everything automatically.
- Sensor history is not backed up; it is only for viewing.
- Nobody has tested a restore. Test one with a small project before you need it.
- Audit entries show who changed what, but they are not a backup.
