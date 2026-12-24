# Floor plans (Phase 40)

The admin adds a floor plan picture (PNG, JPEG or a PDF page) for a block and its floors. The app reads it into rooms, you check and fix it, and press **Save**. Then the 3D view uses the real number of floors and flat positions, and "Enter flat" uses the real rooms.

Open it from **Home → Quick links → Floor plans** (admin only).

## Without any set-up

Pick **Draw the rooms by hand**. Everything works without AI: add flats and rooms, type their sizes (or drag them over the picture), mark front doors, doors and windows, drag the red sensor circles (**Hide sensors** clears them from the drawing). Nothing is saved until you press **Save floor plan**; each save is a new version you can open again later.

## Reading a plan with AI (optional, free)

The app never holds an AI key. A key lives only in your Cloudflare Worker (the same free Worker as phone alerts, see `docs/PUSH.md`).

1. Make a free Gemini key at Google AI Studio (aistudio.google.com, "Get API key"). Do not paste it anywhere except the next command.
2. In the project folder (Windows PowerShell):

```powershell
npx wrangler secret put GEMINI_API_KEY --config push-worker/wrangler.toml
```

3. Paste the key when asked. Then deploy the Worker again:

```powershell
npx wrangler deploy --config push-worker/wrangler.toml
```

4. In `.env.local` make sure `VITE_PUSH_WORKER_URL` is your Worker address (or set `VITE_PLAN_WORKER_URL` to use another one). Rebuild the app.

Optional: `GEMINI_MODEL` in `push-worker/wrangler.toml` `[vars]` changes the model (default `gemini-2.5-flash`).

## What is sent, and what is kept

- The picture (shrunk to at most 1600 px) is sent from the phone to your Worker, and the Worker sends it to Google Gemini to read. Only an admin of the society can do this: the Worker checks the signed-in user.
- The app keeps a small copy (about 1000 px wide, under 110 KB) next to the layout in Firestore, so you can review it later. The AI service's own retention is Google's; free-tier requests may be used by Google to improve its products. Do not send plans you must keep confidential.
- No key, password or secret is in the app or in git.

## How flats are matched

Under **Which flat is which** you pick the plan flat for each real flat, floor by floor. Picking one that is already taken swaps the two flats. **Use on every floor** copies the choice to all floors of the plan; **Match in order again** goes back to the starting order (left to right, then top to bottom; A-2 comes before A-10). The choice is saved with the plan and its versions. A flat set to "Not on this plan" keeps a standard slab and the typical layout.

## What the 3D view shows

- **Outside:** flat widths, windows and balconies come from the plan. The bottom of the plan is the front of the tower; flats behind others are on the back. If a flat has no window marked on its outside wall, typical windows are drawn. Plan flats that no real flat uses have grey windows and cannot be opened.
- **Inside:** rooms, doors and windows come from the plan. Furniture, colours, finishes and the view from the window are only an illustration, and the screen says so.

One plan can cover many floors that look alike (for example floors 1 to 12). Two plans of one block cannot cover the same floor.

## Limits

- Pictures: PNG or JPEG or PDF, up to 12 MB. Layout up to 24 flats and 120 rooms per plan.
- The free Gemini tier has request limits; if the reader says it is busy, wait a minute or draw by hand.
- Only the admin can write plans (Firestore rules); residents can read them so the 3D view works.

## Not tested here

- The real Gemini reader and the real Cloudflare deploy (tested only with a fake answer).
- How accurate it is on real, hand-drawn or low-quality plans, especially doors and windows.
- Touch dragging of the editor on real phones, and PDF rendering on real devices.
- Speed of the furnished rooms on real phones (**Light** mode turns shadows and reflections off).
