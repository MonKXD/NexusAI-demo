# Sensor data format

The ESP32 answers GET /readings with JSON:

| Field | Unit | Type |
|---|---|---|
| deviceId | | text |
| uptimeMs | ms since boot | number |
| demo | true only for fake data | boolean |
| voltage | V | number or null |
| current | A | number or null |
| power | W | number or null |
| energy | kWh | number or null |
| flowRate | L/min | number or null |
| totalWater | L | number or null |
| pressure | bar | number or null |
| tankLevel | % | number or null |
| turbidityVoltage | V | number or null |
| fireDetected | | true, false or null |

Rules:
- null means no valid reading. Never replace it with a default.
- Poll every 2 to 3 seconds. After 10 seconds without a new reading, show
  "Sensor offline".
- If uptimeMs stops increasing, treat the data as stale.
- Suggested local address on the ESP32 hotspot: http://192.168.4.1/readings

## Cloud path (added in Phase 5)
- The board also writes its latest reading to `societies/{societyId}/sensorLatest/{deviceUid}`
  every 15 s, and at once when fire status changes. `receivedAt` is the server time.
- Because uploads are every 15 s, the cloud copy is "Sensor offline" after **45 s** (the local
  Wi-Fi rule stays 10 s). This is a deliberate deviation from the 10 s rule above.
- Free-plan maths: 15 s uploads = 5,760 writes per day per device (limit 20,000/day); each open
  app reads only changes. Add history writes sparingly.
- Web browsers cannot read http://192.168.4.1 from an https page, so the website uses the cloud path.

## History path (added in Phase 9a)
- The board also writes one record to `societies/{societyId}/sensorHistory/{random id}` every 15 minutes
  (`HISTORY_UPLOAD_MS`, 96 writes a day), using the same fields and rules as the latest reading.
- The water and electricity screens draw the last 24 hours and the last 7 days from these records.
  Use per day is worked out from the `energy` and `totalWater` counters (rises only; a counter reset is skipped).
  A day with no records shows "--", never 0.
- Free-plan maths: 15 s uploads (5,760) + 96 history writes = 5,856 writes per day per device.
- Leak and power alerts run inside open apps (no server). They never use DEMO readings.
