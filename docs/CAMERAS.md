# Cameras (Phase 10a)

A phone placed at a spot becomes a camera. Admin, facility manager and guard watch it live in the app.

- **Live only.** Nothing is recorded or stored. There is no sound.
- **Pairing.** The society admin adds a camera and makes a 6-digit code (works once, lasts 8 minutes). On the camera phone, sign in with its own approved account, open Cameras, then "Use this phone as a camera", and type the code.
- **How video travels.** Directly between the two devices (WebRTC). Only the set-up messages pass through the database, and they are deleted when the viewer leaves. The free plan has no relay server, so a strict mobile network can block the video; the same Wi-Fi always works best. A public Google STUN server is used to find each device's public address.
- **Keep the camera phone** open, on power, with the screen on. A sleeping phone stops sending.
- **Limits.** Up to 3 people can watch one camera at a time.
- **Not tested yet:** real phones, mobile networks, the Android app's camera permission, and long running time.

## Added in 10a
- **Online or Offline.** While sharing, the camera phone writes a small "still here" mark every 2 minutes (about 720 writes a day per camera on the free plan). A camera is Online for 5 minutes after its last mark. Stopping on purpose shows Offline at once. If a camera goes quiet, the admin's and facility manager's open app raises a notice (at most once every 6 hours).
- **Save picture** keeps one still image on the watcher's own device. Nothing is uploaded.
- **Front or back camera** is chosen on the camera phone before sharing.
- **Full screen** (and landscape where the device allows it).
- **Dashboard** shows all cameras at once. The first 6 online cameras connect by themselves; the rest wait for a tap.
