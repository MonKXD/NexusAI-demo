# Fire alarm: what Nexus AI is, and what must back it up

**Nexus AI is not a certified fire alarm.** Treat it as an extra warning, never the only one.

## Why it cannot be the only alarm
- Alerts sound only while the app is open on a screen. A phone that is asleep, locked or switched off cannot ring.
- Phone alerts (docs/PUSH.md) are optional, untested and only sent while some staff app is open. They are not a fire alarm.
- The warning depends on Wi-Fi, the internet, Firebase and the ESP32 board all working.
- Sensors in this project are hobby parts. They are not tested to fire-safety standards.

## What you must keep
1. A certified fire alarm panel with smoke and heat detectors and sirens, installed and checked by a licensed fire-safety company, as your local rules require.
2. Fire extinguishers and clear exit routes, checked on the schedule your fire officer gives you.
3. A written plan: who calls the fire brigade, where people gather, who has the master key.

## Optional: a cheap siren that works without any phone
You can wire a loud buzzer or siren to the ESP32 so it sounds even when nobody has the app open.
1. Use a relay module (not the ESP32 pin directly) to switch a 12 V siren. Ask an electrician for the wiring and a separate power supply.
2. The board code switches the relay when its own flame or smoke reading passes the limit. The board decides by itself; it does not wait for the internet.
3. Add a test button and test it every month. Write the date down.
4. This is still an extra, not a replacement for point 1 above.

## Honest limits
- The board siren is not built or tested in this project yet (no firmware for it).
- A false alarm or a missed alarm is possible. Do not rely on it for life safety.
