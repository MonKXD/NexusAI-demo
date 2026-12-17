// Nexus AI sensor board. Board: ESP32 DevKit V1. UNTESTED on real hardware.
// Library needed (Arduino Library Manager): "PZEM004Tv30" by Jakub Mandula.
// A reading the board cannot take is sent as null so the app shows "--" (never a made-up value).
#include <WiFi.h>
#include <WebServer.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <PZEM004Tv30.h>
#include "config.h"
#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Copy secrets.example.h to secrets.h and fill it in."
#endif

WebServer server(80);
PZEM004Tv30 pzem(Serial2, PIN_PZEM_RX, PIN_PZEM_TX);
volatile uint32_t flowPulses = 0;
void IRAM_ATTR onFlow() { flowPulses++; }

String idToken; uint32_t tokenAt = 0, deviceUid_ready = 0; String deviceUid;
uint32_t lastUpload = 0, lastHistory = 0, lastFlowMs = 0; bool lastFire = false, lastFireKnown = false;
float flowLpm = NAN, totalLitres = 0;

static String num(float v, int d = 1) { return isnan(v) ? String("null") : String(v, d); }

float readTankPercent() {
  digitalWrite(PIN_US_TRIG, LOW); delayMicroseconds(3);
  digitalWrite(PIN_US_TRIG, HIGH); delayMicroseconds(12); digitalWrite(PIN_US_TRIG, LOW);
  unsigned long us = pulseIn(PIN_US_ECHO, HIGH, 30000);
  if (us == 0) return NAN;                      // no echo: unknown, not "empty"
  float cm = us * 0.0343f / 2.0f;
  if (cm < 20 || cm > TANK_EMPTY_CM + 30) return NAN; // outside the sensor's real range
  float p = (TANK_EMPTY_CM - cm) / (TANK_EMPTY_CM - TANK_FULL_CM) * 100.0f;
  return constrain(p, 0.0f, 100.0f);
}

float readPressureBar() {
  int raw = analogRead(PIN_PRESSURE);
  if (raw < 50) return NAN;                     // wire off or sensor unplugged
  float v = raw * 3.3f / 4095.0f;
  return constrain((v - PRESSURE_V_MIN) / (PRESSURE_V_MAX - PRESSURE_V_MIN) * PRESSURE_BAR_MAX, 0.0f, PRESSURE_BAR_MAX);
}

float readTurbidityVolts() { return analogRead(PIN_TURBIDITY) * 3.3f / 4095.0f; } // uncalibrated; the app says so

void sampleFlow() {
  uint32_t now = millis();
  if (now - lastFlowMs < 2000) return;
  noInterrupts(); uint32_t p = flowPulses; flowPulses = 0; interrupts();
  totalLitres += p / FLOW_PULSES_PER_L;
  flowLpm = (p / FLOW_PULSES_PER_L) / ((now - lastFlowMs) / 60000.0f);
  lastFlowMs = now;
}

// Same JSON for the local page and the cloud upload. Key names follow docs/SENSORS.md.
String readingsJson(bool fireOut, bool fireKnown) {
  float v = pzem.voltage(), c = pzem.current(), w = pzem.power(), e = pzem.energy();
  String j = "{";
  j += "\"deviceId\":\"" + deviceUid + "\",\"uptimeMs\":" + String(millis()) + ",\"demo\":" + (DEMO_DATA ? "true" : "false");
  j += ",\"voltage\":" + num(v) + ",\"current\":" + num(c, 2) + ",\"power\":" + num(w) + ",\"energy\":" + num(e, 3);
  j += ",\"tankLevel\":" + num(readTankPercent(), 0) + ",\"flowRate\":" + num(flowLpm, 1) + ",\"totalWater\":" + num(totalLitres, 1);
  j += ",\"pressure\":" + num(readPressureBar(), 1) + ",\"turbidityVoltage\":" + num(readTurbidityVolts(), 2);
  j += ",\"fireDetected\":" + String(fireKnown ? (fireOut ? "true" : "false") : "null") + "}";
  return j;
}

bool fireNow() { return digitalRead(PIN_FLAME) == FLAME_ACTIVE_LEVEL; }

void handleReadings() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.send(200, "application/json", readingsJson(fireNow(), true));
}

// ---- Cloud (Firebase REST). The device signs in with its own account; rules let it write only its own doc. ----
bool signIn() {
  WiFiClientSecure tls; tls.setInsecure(); // TODO(owner): pin Google's root CA before real use
  HTTPClient http;
  http.begin(tls, String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + FIREBASE_API_KEY);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(String("{\"email\":\"") + DEVICE_EMAIL + "\",\"password\":\"" + DEVICE_PASSWORD + "\",\"returnSecureToken\":true}");
  if (code != 200) { http.end(); return false; }
  String body = http.getString(); http.end();
  auto pick = [&](const char* key) { int i = body.indexOf(String("\"") + key + "\""); if (i < 0) return String(); i = body.indexOf('"', body.indexOf(':', i) + 1); return body.substring(i + 1, body.indexOf('"', i + 1)); };
  idToken = pick("idToken"); deviceUid = pick("localId"); tokenAt = millis();
  return idToken.length() > 0 && deviceUid.length() > 0;
}

String fieldsFromJson(const String& j) { // turns our flat JSON into Firestore REST fields
  String out = "{"; int i = 1; bool first = true;
  while (i < (int)j.length() - 1) {
    int k1 = j.indexOf('"', i), k2 = j.indexOf('"', k1 + 1); String key = j.substring(k1 + 1, k2);
    int vs = k2 + 2, ve = j.indexOf(',', vs); if (ve < 0) ve = j.length() - 1;
    String val = j.substring(vs, ve); i = ve + 1;
    String f;
    if (val == "null") f = "{\"nullValue\":null}";
    else if (val == "true" || val == "false") f = "{\"booleanValue\":" + val + "}";
    else if (val.startsWith("\"")) f = "{\"stringValue\":" + val + "}";
    else f = "{\"doubleValue\":" + val + "}";
    if (!first) out += ","; out += "\"" + key + "\":" + f; first = false;
  }
  return out + ",\"receivedAt\":{\"timestampValue\":\"REQUEST_TIME\"}}";
}

// path is "sensorLatest/<uid>" (overwritten every upload) or "sensorHistory/<new id>" (one small record kept for the trend charts).
void uploadCloud(const String& json, const String& path) {
  if (WiFi.status() != WL_CONNECTED) return;
  if (idToken.isEmpty() || millis() - tokenAt > 50UL * 60UL * 1000UL) { if (!signIn()) return; }
  // receivedAt must equal the server's request time: use a field transform instead of a client clock.
  String base = String("https://firestore.googleapis.com/v1/projects/") + FIREBASE_PROJECT_ID + "/databases/(default)/documents:commit";
  String doc = String("projects/") + FIREBASE_PROJECT_ID + "/databases/(default)/documents/societies/" + SOCIETY_ID + "/" + path;
  String fields = fieldsFromJson(json); fields.replace(",\"receivedAt\":{\"timestampValue\":\"REQUEST_TIME\"}}", "}");
  String body = "{\"writes\":[{\"update\":{\"name\":\"" + doc + "\",\"fields\":" + fields + "},\"updateTransforms\":[{\"fieldPath\":\"receivedAt\",\"setToServerValue\":\"REQUEST_TIME\"}]}]}";
  WiFiClientSecure tls; tls.setInsecure(); // TODO(owner): pin the root CA
  HTTPClient http; http.begin(tls, base);
  http.addHeader("Content-Type", "application/json"); http.addHeader("Authorization", "Bearer " + idToken);
  int code = http.POST(body); http.end();
  if (code == 401 || code == 403) idToken = ""; // sign in again next time
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_US_TRIG, OUTPUT); pinMode(PIN_US_ECHO, INPUT);
  pinMode(PIN_FLAME, INPUT); pinMode(PIN_FLOW, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_FLOW), onFlow, FALLING);
  analogReadResolution(12);
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  WiFi.softAP("NexusAI-Sensors");              // phone joins this for http://192.168.4.1/readings (set a password before real use)
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  server.on("/readings", handleReadings);
  server.begin();
  lastFlowMs = millis();
}

void loop() {
  server.handleClient();
  sampleFlow();
  bool fire = fireNow();
  bool changed = !lastFireKnown || fire != lastFire;
  if (changed || millis() - lastUpload >= CLOUD_UPLOAD_MS) { // fire changes upload immediately
    lastFire = fire; lastFireKnown = true; lastUpload = millis();
    uploadCloud(readingsJson(fire, true), String("sensorLatest/") + deviceUid);
  }
  // One history record every HISTORY_UPLOAD_MS (96 a day at 15 minutes) for the water and electricity charts.
  if (millis() - lastHistory >= HISTORY_UPLOAD_MS) {
    lastHistory = millis();
    uploadCloud(readingsJson(fire, true), String("sensorHistory/") + deviceUid + "-" + String(esp_random(), HEX)); // random id so a reboot never reuses one
  }
}
