# Design

Concept: status-first Home, warm cream and serif, premium and launch-ready (awaiting owner approval).
Figma file: https://www.figma.com/design/6lSzaMSBlwnU286zu4nhQe

## Decisions
- The hand-drawn building was removed (looked childish). Home is a calm status hero ("All quiet in Block B.") plus data cards (gauge, sparkline, offline state) and a "See the building in 3D" card.
- 3D digital twin is the explore tool (More menu): rotate, slice floors, layers, history replay. Home is the fast glance.
- Type: system font stacks (Segoe UI on Windows, SF on Apple, Roboto on Android) for text, system monospace for labels, tags, dates and numbers, and system serif reserved for editorial headings. Nothing is downloaded, so it works offline. Palette: earthy cream, brick, turmeric, peacock teal. Status colours stay clear.
- Kept by owner: Complaints empty state with caretaker and "Sab theek hai!".
- Brand pieces (caretaker, logo, app icon) are placeholders; see docs/ILLUSTRATOR-BRIEF.md.
- Light/dark: two token collections (Figma Starter allows 1 mode per collection).

## Rules
- Decoration never encodes sensor state. Sample values and QR codes are labelled.
- Mobbin research was not possible (paid plan required).

## Figma contents
Phone (light/dark): Home, Live sensors, Fire alert (test mode), Complaints, Visitor pass, Payments (demo), Complaints empty state, Splash, Sign in.
Laptop (light/dark): Home, Live sensors. Also: Brand sheet, Motion and states guide.
Phone Live sensors, Fire alert (test mode), Complaints list, Visitor pass and Payments are now redrawn in the new layout (Light and Dark). Phone Home has a larger 3D card, sample trend arrows, and a "Home scrolled" frame with a Today strip (visitors, bookings, dues - all labelled sample/demo). QR codes are placeholders and not scannable.

Added after owner feedback (all sample data, Light and Dark):
- Amenities booking, 3 phone screens: list with a busyness strip per place, slot picker with day dots, booking confirmed. Five-level colour scale (Plenty free, Filling up, Busy, Almost full, Full), always paired with words and a legend, plus a "most used" star. Offline bookings show Pending.
- 3D digital twin (redrawn from the owner's reference idea: real building beside its blueprint twin, dashed callouts to data panels). Phone: one building with a drag-to-compare handle (Real | Both | Twin), callouts for Fire/Power/Water tank, layer chips, floor slider, history replay. Laptop: side-by-side real and twin buildings joined by dashed lines through the callout panels, layer and floor panels, replay bar. The selected floor is highlighted in turmeric (it shows the selection, not sensor state). The building is an original simple drawing; a real 3D model source is still to be decided (Phase 11).
- Campus twin (replaces the building-only twin): whole society as an isometric architectural model (3 towers, clubhouse, pool, gym, parking, gate, water tank, pump room, roads, trees, cars). Tap any place for its live card, layer chips (Water, Power, Fire, Cameras), Day/Night slider, rotate buttons (Front/Right/Back/Left, 4 angles drawn), zoom, history replay. Moving cars/trees are decoration only. Phone, laptop, angles and an interaction guide are in Figma. Real rotation/interaction is built in code in Phase 11.
- Role dashboards (phone + laptop, Light and Dark, each with its own bottom bar or side menu): Society admin, Security guard, Facility manager (maintenance staff use the same Tasks screen limited to their own orders), Accountant. Key phone screens: Admin Requests, Guard Visitor scan, Facility Work orders, Accountant Invoices. One role per person; the app opens that role's dashboard (profile switcher only for people with two roles). Not drawn: Visitor and Maintenance-only home screens.
- Background: hexagon/cube lattice with a diagonal gradient fade behind every screen (white hairlines on warm cream in Light, soft cream hairlines on brown in Dark). Cards stay opaque so text stays readable. To be built as an SVG in code.
- Not drawn yet: laptop Amenities was done; Visitor role home is not. Real busyness will come from real bookings (Phase 8-11).
