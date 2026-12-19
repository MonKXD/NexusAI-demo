# Accessibility (Phase 16)

## What you can do now
- **Text size** (the Aa button next to the globe on every screen, or More > Appearance): Normal, Large (15% bigger) or Extra large (30% bigger). Remembered on that device.
- **Keyboard**: press Tab on any screen and the first stop is "Skip to content". Every button, link and field shows a clear outline when it has focus.
- **Screen readers**: the main page area is a labelled landmark; buttons and pictures have names. The tank level is only announced as a meter when there is a real reading; with no reading it is described as "no reading", never a made-up number.
- **Colour is never the only signal**: status chips carry a mark (tick for OK, triangle for warning, cross for a problem) and parking-style dots use different shapes.
- Text contrast was raised so small grey and amber text meets the WCAG AA level in light mode.

## Checked automatically
Browser tests run the axe checker (WCAG A and AA) on 14 screens in light mode, 2 screens in dark mode and 1 at Large text. Serious and critical findings fail the test.

## Not done / untested
- Reduce-motion and a high-contrast theme were not chosen for this phase.
- Not tried with a real screen reader (TalkBack, VoiceOver, NVDA) or on real phones. Automatic checks catch only part of the problems; a person using a screen reader should try the main tasks.
- The 3D view is a picture: use "Pick from a list (keyboard)" there instead.
- Extra large text on very small phones may need scrolling.
- Only 14 screens were scanned; the other screens were not.
