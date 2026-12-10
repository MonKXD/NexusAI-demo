# Hardware guide (ESP32 sensor board)

> **Status: UNTESTED.** The firmware in `firmware/nexus_esp32/` has not been compiled or run on a real board. Pins in `config.h` are placeholders. Tell us your real wiring and we will update it.

## Safety first
- **PZEM-004T measures mains voltage (230 V).** Only a qualified electrician should wire its mains side. Wrong wiring can kill or start a fire. Use a fuse or breaker and an enclosure.
- **The flame sensor is NOT a fire alarm.** It can miss a fire or give false alarms. Keep your certified smoke/fire alarms and call the fire brigade (101).
- Turbidity here is a rough number, **not a drinking-water test**.
- A sleeping phone cannot sound the app alarm.

## Board and parts
ESP32 DevKit V1 (ESP32-WROOM-32), PZEM-004T v3, JSN-SR04T or HC-SR04 ultrasonic, water flow sensor (e.g. YF-S201), flame sensor, pressure sensor, turbidity sensor.

## Wiring notes (pins are placeholders)
| Sensor | ESP32 pin (config.h) | Note |
|---|---|---|
| PZEM TX / RX | 16 / 17 | PZEM logic is 5 V; its TX needs a divider to 3.3 V |
| Ultrasonic trig / echo | 5 / 18 | echo is 5 V: use two resistors (1k + 2k) divider |
| Flow pulse | 27 | 5 V sensors need a divider |
| Flame | 14 | digital output |
| Pressure | 34 | analog, 0.5-4.5 V sensors need a divider to stay below 3.3 V |
| Turbidity | 35 | analog, same divider rule |

## Install (Windows)
1. Install Arduino IDE 2, then add "esp32 by Espressif" in Boards Manager and the "PZEM004Tv30" library.
2. Copy `secrets.example.h` to `secrets.h` and fill it in. Never commit `secrets.h`.
3. Select board "ESP32 Dev Module", pick the COM port, Upload.
4. Open `http://192.168.4.1/readings` while joined to the `NexusAI-Sensors` Wi-Fi to see the JSON.

## Cloud upload
Every 15 s, and immediately when fire status changes. The board signs in with its own device account (see FIREBASE-SETUP.md). Known gaps: TLS certificate is not pinned yet and the hotspot has no password yet; fix both before real use.
