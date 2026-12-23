# Photo mode, fly-through recording and the Showcase (Phase 41)

## Photo mode (3D view)
- Open the 3D view and press **Photo mode**. The titles, tabs, side panels and the alert ring go away; a small panel stays. **Escape** or **Close photo mode** returns.
- **Camera:** keep the current view, the whole society, any flat or facility, or the first or last frame of a saved path. Drag the view to frame the shot.
- **Time of day:** Day or Night (the same lighting as the 3D view's Day / Night button).
- **Picture size:** screen size (1x), sharp (2x), or the largest (up to 4096 px wide). The size is cut down to what the device can draw (low-end devices: 2048 px); the message after saving says so. The shape of your screen is kept.
- **Label option:** tick "Add a small model, not a photo label" to burn that text into the picture.
- **Share the last picture** appears after saving, only on devices whose browser can share files (most phones). Untested on real phones.
- **Save picture (PNG)** saves `nexus-3d-<date>-<time>.png` to the device. Place names, the alert ring and the on-screen controls are not in the picture.
- Everyone who can open the 3D view can use photo mode. **Nothing is uploaded.**

## Fly-through video
- **Record fly-through** records the camera flying along a path, with a progress bar and a **Cancel** button. Cancelling saves nothing and puts the camera back.
- Built in: **Tower top to front** (8 seconds). The admin can save more (see below).
- Format: **WebM** where the browser can make it, **MP4** where only that is possible (for example Safari). Browsers that cannot record show a note. Chrome, Edge and Firefox on a computer are the safe choice.
- The video is made in the browser from the 3D canvas and saved to the device. Nothing is uploaded.

## Camera paths (admin)
- In photo mode: **Camera paths on this device**. Frame a shot, **Add this view as a point** (2 to 12 points), name the path, choose 6, 8, 12 or 20 seconds, **Save path**.
- Paths are stored **on this device only** (browser storage), at most 10. They are not shared with other devices.

## Showcase (everyone who can browse; the admin manages)
- Home > **Showcase**, or **Open the Showcase** in photo mode.
- The admin adds an entry: a title, an optional caption, a **From this** picture, a **To this** picture, and an optional video link.
- Each entry has a slider: move it to compare. Pictures are shrunk to small JPEGs (about 1000 px wide) and stored in the society's database. At most 12 entries.
- **Videos are not stored** (the free plan has no file storage and a database record holds only about 1 MB). Paste a link (`https://` only, no sign-in in the link). It is shown as a link that opens in a new tab, never played inside the app.
- Visitors do not see the Showcase.

## Rules and limits
- Firestore: `societies/{sid}/showcase/{id}` is read by anyone who can browse, created and deleted by the admin only, never edited. Pictures must be JPEG data of at most 120000 characters, the link must be `https://`. **Publish the new Firestore rules** before using the Showcase for real.
- No paid service, no key.

## Untested
- Real phones and low-end devices: picture sizes, memory, battery, recording speed and frame rate.
- Recording in Safari, Firefox and inside the Android and Windows apps (the browser test uses Chromium).
- Downloads inside the Android, iOS and desktop app shells.
- Screen readers on real devices; native-speaker review of the translations.
