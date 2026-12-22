# Parcels at the gate (Phase 34)

- **Guard:** Parcels page → "Log a parcel". Type the flat, pick the resident if more than one, then courier, optional shelf or slot, note and photo. The resident gets an alert (and a phone push if push is set up).
- **Resident:** Parcels page → "Expecting a parcel?" tells the guard what to look for. When it arrives the guard taps "Receive parcel" and adds the shelf. The resident then taps "Mark collected"; their name and the time are saved. An expected parcel that has not arrived can be cancelled.
- **Admin and facility manager** can view the log. **Admin** can save every parcel (not photos) from Export data.
- Collected parcels leave the lists after 30 days. Waiting and expected parcels always show.
- The photo is a small compressed picture saved inside the parcel record (same method as helper photos).
- Rules: `parcels/{id}` in `firestore.rules` (guard creates "waiting" for a resident of that flat; resident creates "expected" for their own flat only; only the owner marks collected; only the owner deletes an expected one). The alert `parcelArrived` must point at a waiting parcel written in the same batch. Tests: `rules-tests/parcels.test.ts`.

**Untested:** real phones (camera for the photo), real push alerts, gate use with several residents in one flat, very many parcels, and the 30-day hiding over real time (tested with fake dates only).
**Not built:** guard marking a parcel collected for a resident without the app (the resident must tap it).
