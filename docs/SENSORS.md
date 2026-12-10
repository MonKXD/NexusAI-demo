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
