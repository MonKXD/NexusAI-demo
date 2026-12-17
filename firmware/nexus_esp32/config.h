// Nexus AI ESP32 settings. UNTESTED on real hardware: pins below are PLACEHOLDERS.
// Change them to match your wiring before uploading. See docs/HARDWARE.md.
#pragma once

// ---- Pins (ESP32 DevKit V1). Placeholders until you confirm your wiring. ----
#define PIN_PZEM_RX   16   // ESP32 RX2  <- PZEM TX
#define PIN_PZEM_TX   17   // ESP32 TX2  -> PZEM RX
#define PIN_US_TRIG   5    // ultrasonic trigger
#define PIN_US_ECHO   18   // ultrasonic echo (MUST go through a 5V->3.3V divider)
#define PIN_FLOW      27   // flow pulse (5V sensors need a divider)
#define PIN_FLAME     14   // flame sensor digital output (LOW = flame on most modules)
#define PIN_PRESSURE  34   // analog, input-only pin
#define PIN_TURBIDITY 35   // analog, input-only pin

// ---- Calibration (measure and change) ----
#define TANK_EMPTY_CM       200.0  // sensor to water when tank is empty
#define TANK_FULL_CM        25.0   // sensor to water when tank is full
#define FLOW_PULSES_PER_L   450.0  // YF-S201 is about 450; check your sensor's datasheet
#define PRESSURE_V_MIN      0.5    // sensor output at 0 bar
#define PRESSURE_V_MAX      4.5    // sensor output at full scale (after divider, as the ESP32 sees it)
#define PRESSURE_BAR_MAX    12.0   // full scale of your sensor
#define FLAME_ACTIVE_LEVEL  LOW

// ---- Timing ----
#define CLOUD_UPLOAD_MS 15000UL    // routine cloud upload (free-quota friendly)
#define HISTORY_UPLOAD_MS 900000UL // one history record every 15 minutes (96 writes a day)
#define DEMO_DATA       true       // readings are from a demo setup until the app owner says otherwise
