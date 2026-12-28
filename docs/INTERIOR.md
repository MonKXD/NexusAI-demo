# Inside a flat (Phase 39)

- In the 3D view, open a flat's card and tap **Enter flat**. You see the inside of the flat from eye height. Tap **Exit flat** to return to the outside view, still on the same flat.
- **Who can enter:** a resident enters only their own flat; the admin and the facility manager enter any flat. Nobody else sees the button.
- **Layouts:** a typical 1 BHK, 2 BHK or 3 BHK plan (rooms, walls, doors, windows). **These are not real plans.** The admin picks one per flat on the flat's card (default 2 BHK). If the admin saved a floor plan (Phase 40, `docs/PLANS.md`), the real rooms are used instead.
- **Furniture and finishes:** only an illustration, placed by the app so that doors and paths stay clear. You cannot walk through it. Light mode turns shadows and reflections off.
- **Slow phones:** while you move, a device that cannot keep up draws a softer picture; it is sharp again as soon as you stop. Nothing is redrawn while you stand still, which saves battery. In a fire alarm the label pulses red; the small sensor light stays red and larger.
- **Moving:** W A S D or the arrow keys on a computer, drag to look; the on-screen stick on a phone, drag to look. Walls stop you. The room buttons jump to a room.
- **Readings:** the society has one sensor board, not one per flat. Its values (fire, water flow, water clarity, power) are pinned in the room where such a sensor would sit (fire in the kitchen, water in the bathroom, power by the front door) and are always labelled as the society board's. "--" means no reading, "Sensor offline" means stale, fire is never "safe" without a current reading. A fire alarm pulses red (still, with less motion on).
- **From an alert:** Show in 3D on an SOS from a flat you may enter opens that flat at its front door.
- **Offline:** works from saved data; the readings follow the board.
- **Untested:** real phones (frame rate, stick feel), many flats at once, screen readers on the room list on real devices, native-speaker review of translations, per-flat sensor boards (not built).
