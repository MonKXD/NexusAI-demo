# Vehicle registry and gate check (Phase 37)

- **Residents** register their own vehicles (Home > Vehicles): number plate, type (car, bike, other), make and model, colour, parking slot, sticker or pass number. A flat can register **at most 3 vehicles**. A plate can be registered only once in the society. The resident can edit the details (not the plate) and remove a vehicle.
- **Admin** sees every vehicle, can search by plate, flat or owner, edit details and remove any vehicle. The admin cannot register vehicles for others.
- **Guard** sees only a plate check: type a plate (spaces, dashes and capitals do not matter) and see the flat, owner name, type, make, colour, parking slot and sticker, or "Not registered". The guard cannot list or browse vehicles (the rules allow a single `get` only).
- **No one else** (facility, accountant, maintenance, visitors) can see vehicles.
- **How the limit of 3 is enforced:** each vehicle takes a slot document `<flat>_<1..3>` in the same write, so a fourth cannot be created, and removing a vehicle must free its slot in the same write. If another phone of the same flat took the slot a moment before, the app tries the next free slot.
- **Not built:** a guest or visitor vehicle log, phone numbers in the lookup, and any export. No flat is shown to other residents.

**Untested:** many vehicles, the gate lookup on real phones and slow networks, flats with unusual names (a name that is only spaces or dashes cannot register), and native-speaker review of the translations. The audit log does not record plate lookups.
