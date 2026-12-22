# Show in 3D from an alert (Phase 38)

- A **Show in 3D** button sits on each leak, fire, water-quality, tank and SOS alert in **Alerts** and in Home's **Latest notices**, and on the Alerts **Fire status** card while a current reading says fire is detected.
- Only roles that can open the 3D view get it (not visitors or the super admin).
- The camera flies to the place, with a pulsing ring and a card showing the alert type and time. **Close alert** returns to the whole society.
  - **SOS**: the sender's flat (found from the directory).
  - **Tank alert**: the water tank.
  - **Leak, fire, water quality**: these come from society-wide sensors and carry no place, so the whole society is shown with a note. Nothing is guessed.
  - If the sender's flat is not drawn in the 3D view, the whole society is shown with a note.
- With "reduce motion" on, the camera jumps and the ring is still. A drag or touch stops a flight.
- **Not built:** gate and parking alerts (they do not exist as alerts yet; the fly-to supports facilities when they do), an alert detail screen, auto-orbit (there is none in the 3D view today).
- **Untested:** a flight on real phones and low-end devices, the SOS-to-flat path with real flat names (unit-tested only), native-speaker review of translations.
