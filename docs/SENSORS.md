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
