/**
 * Hairc2Harvest - NodeMCU ESP32-S firmware
 *
 * Reads a 7-in-1 RS485 soil sensor (NPK + temperature + moisture + EC + pH)
 * and posts real readings to the Hairc2Harvest API.
 *
 * Scope: monitoring only. No heater, mixing motor, relay, exhaust fan control,
 * automatic certification, or compost quality decisions.
 *
 * Secrets:
 * - Keep your existing secrets.h macro names:
 *     API_URL_VALUE
 *     DEVICE_API_KEY_VALUE
 * - Copy esp32/secrets.example.h to esp32/secrets.h and fill in real values.
 * - Do not commit secrets.h.
 *
 * Libraries (Arduino IDE / PlatformIO):
 * - ArduinoJson (v6+)
 * - WiFi / WiFiClientSecure / HTTPClient are included with ESP32 Arduino core
 *
 * RS485 wiring (automatic-direction MAX3485 module):
 * - ESP32 GPIO17 (TX2) -> module TXD
 * - ESP32 GPIO16 (RX2) -> module RXD
 * - Module VCC -> ESP32 3.3V; grounds must be common
 * - Module D+/A and D-/B -> sensor A and B (swap if there is no response)
 * - No DE/RE GPIO connection is needed.
 *
 * The soil sensor is rated 5-30V; power it from the regulated 5V supply, not
 * the ESP32 3.3V pin. Do not connect USB and external 5V simultaneously unless
 * the board supports safe dual powering.
 *
 * IMPORTANT:
 * - Register addresses, scaling, baud rate, and function code vary by sensor
 *   model. Confirm them against your sensor's datasheet before use.
 * - The defaults below match a common JXCT-style 7-in-1 RS485 soil sensor.
 * - Do not send fake test values in production.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "secrets.h"

// -----------------------------------------------------------------------------
// Device / network
// -----------------------------------------------------------------------------
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

const char* DEVICE_ID = "ESP32-001"; // Must match server DEVICE_ID

// Paste the root CA certificate for your deployed HTTPS endpoint here.
// For local HTTP LAN testing, use an http:// API_URL_VALUE and the code will
// use plain WiFiClient (no certificate validation). Do NOT use setInsecure().
const char* ROOT_CA = R"cert(
-----BEGIN CERTIFICATE-----
PASTE_ROOT_CA_CERTIFICATE_HERE
-----END CERTIFICATE-----
)cert";

const unsigned long SEND_INTERVAL_MS = 15000;
const unsigned long WIFI_RETRY_MS    = 5000;
const unsigned long HTTP_TIMEOUT_MS  = 10000;

// -----------------------------------------------------------------------------
// RS485 / Modbus (adjust to your sensor datasheet)
// -----------------------------------------------------------------------------
static const uint8_t  RS485_RX_PIN   = 16;   // Module RXD
static const uint8_t  RS485_TX_PIN   = 17;   // Module TXD
static const uint32_t RS485_BAUD     = 4800; // Seller example; verify sensor settings
static const uint8_t  SENSOR_ADDR    = 0x01;
static const uint8_t  MODBUS_FUNC    = 0x03; // 0x03 = Read Holding Registers
static const uint16_t REG_START      = 0x0000;
// Seller example uses seven registers (19-byte Modbus response); confirm the
// actual model's register map/count before relying on decoded measurements.
static const uint16_t REG_COUNT      = 7;    // moisture,temp,ec,ph,n,p,k

// Scaling for the default JXCT-style map. Change if your datasheet differs.
static const float MOISTURE_SCALE = 0.1f;   // %RH
static const float TEMP_SCALE     = 0.1f;   // deg C
static const float EC_SCALE       = 1.0f;   // uS/cm
static const float PH_SCALE       = 0.1f;   // pH
static const float N_SCALE        = 1.0f;   // mg/kg
static const float P_SCALE        = 1.0f;   // mg/kg
static const float K_SCALE        = 1.0f;   // mg/kg

// -----------------------------------------------------------------------------
// Optional MQ-137 (NOT installed/calibrated by default)
// -----------------------------------------------------------------------------
// Leave disabled until the MQ-137 is installed, warmed up, and calibrated.
// GPIO34 must only receive a safe divided voltage: use 10k from module AO to
// GPIO34 and 15k from GPIO34 to GND if AO can reach 5V. Never send raw ADC
// voltage as ammonia ppm.
static const bool  MQ137_ENABLED = false;
static const uint8_t MQ137_ADC_PIN = 34;    // ADC1 pin (input only)
static const float MQ137_ADC_REF_V = 3.3f;
static const int   MQ137_ADC_MAX   = 4095;

// Placeholder conversion. Replace with your real calibration curve.
float mq137PpmFromVoltage(float voltage) {
  // TODO: replace with calibrated ppm calculation.
  (void)voltage;
  return NAN;
}

// -----------------------------------------------------------------------------
// Globals
// -----------------------------------------------------------------------------
HardwareSerial RS485Serial(2);
unsigned long lastSendMs = 0;
unsigned long lastWifiAttemptMs = 0;

struct SoilReading {
  float moisture;
  float temperature;
  float ec;
  float ph;
  float nitrogen;
  float phosphorus;
  float potassium;
  bool valid;
};

static uint16_t modbusCRC(const uint8_t* buf, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= buf[i];
    for (uint8_t b = 0; b < 8; b++) {
      if (crc & 0x0001) {
        crc = (crc >> 1) ^ 0xA001;
      } else {
        crc >>= 1;
      }
    }
  }
  return crc;
}

static void flushRS485Input() {
  while (RS485Serial.available()) {
    (void)RS485Serial.read();
  }
}

static bool modbusReadRegisters(uint8_t addr, uint8_t func, uint16_t startReg,
                                uint16_t count, uint16_t* outRegs) {
  uint8_t frame[8];
  frame[0] = addr;
  frame[1] = func;
  frame[2] = (startReg >> 8) & 0xFF;
  frame[3] = startReg & 0xFF;
  frame[4] = (count >> 8) & 0xFF;
  frame[5] = count & 0xFF;
  uint16_t crc = modbusCRC(frame, 6);
  frame[6] = crc & 0xFF;         // CRC low byte first
  frame[7] = (crc >> 8) & 0xFF;   // CRC high byte

  flushRS485Input();
  RS485Serial.write(frame, sizeof(frame));
  RS485Serial.flush();

  const size_t expected = 5 + (size_t)count * 2; // addr,func,byteCount,data...,crc
  uint8_t resp[5 + 2 * 20];
  if (count > 20) return false;

  const unsigned long deadline = millis() + 1000;
  size_t idx = 0;
  while (millis() < deadline && idx < expected) {
    if (RS485Serial.available()) {
      resp[idx++] = (uint8_t)RS485Serial.read();
    }
  }

  if (idx != expected) {
    Serial.print("RS485 timeout/short response. bytes=");
    Serial.println((int)idx);
    return false;
  }

  uint16_t respCrc = (uint16_t)resp[expected - 2] | ((uint16_t)resp[expected - 1] << 8);
  uint16_t calcCrc = modbusCRC(resp, expected - 2);
  if (respCrc != calcCrc) {
    Serial.println("RS485 CRC mismatch.");
    return false;
  }
  if (resp[0] != addr || resp[1] != func) {
    Serial.println("RS485 unexpected address/function.");
    return false;
  }
  if (resp[2] != count * 2) {
    Serial.println("RS485 unexpected byte count.");
    return false;
  }

  for (uint16_t i = 0; i < count; i++) {
    outRegs[i] = ((uint16_t)resp[3 + i * 2] << 8) | (uint16_t)resp[4 + i * 2];
  }
  return true;
}

static float decodeSignedTemp(uint16_t raw, float scale) {
  // Some sensors encode negative temperatures as signed 16-bit.
  int16_t s = (int16_t)raw;
  return (float)s * scale;
}

static SoilReading readSoilSensor() {
  SoilReading r;
  r.valid = false;

  uint16_t regs[REG_COUNT] = {0};
  if (!modbusReadRegisters(SENSOR_ADDR, MODBUS_FUNC, REG_START, REG_COUNT, regs)) {
    return r;
  }

  // Default JXCT-style mapping:
  //   0 moisture, 1 temperature, 2 EC, 3 pH, 4 N, 5 P, 6 K
  // Adjust indices/scaling for your sensor datasheet if needed.
  r.moisture    = regs[0] * MOISTURE_SCALE;
  r.temperature = decodeSignedTemp(regs[1], TEMP_SCALE);
  r.ec          = regs[2] * EC_SCALE;
  r.ph          = regs[3] * PH_SCALE;
  r.nitrogen    = regs[4] * N_SCALE;
  r.phosphorus  = regs[5] * P_SCALE;
  r.potassium   = regs[6] * K_SCALE;
  r.valid = true;

  return r;
}

static bool isHttpUrl(const char* url) {
  return strncmp(url, "http://", 7) == 0;
}

static bool isHttpsUrl(const char* url) {
  return strncmp(url, "https://", 8) == 0;
}

static void connectWiFiIfNeeded() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiAttemptMs < WIFI_RETRY_MS) return;
  lastWifiAttemptMs = millis();

  Serial.print("Connecting to Wi-Fi: ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

static void printWiFiStatus() {
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Wi-Fi connected. IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("Wi-Fi not connected.");
  }
}

static bool readAmmoniaPpm(float* outPpm) {
  if (!MQ137_ENABLED || outPpm == nullptr) return false;

  // Average a few ADC samples for stability.
  const int samples = 10;
  uint32_t sum = 0;
  for (int i = 0; i < samples; i++) {
    sum += (uint32_t)analogRead(MQ137_ADC_PIN);
    delay(10);
  }
  float raw = (float)sum / (float)samples;
  float voltage = (raw / (float)MQ137_ADC_MAX) * MQ137_ADC_REF_V;

  float ppm = mq137PpmFromVoltage(voltage);
  if (!isfinite(ppm)) {
    Serial.println("MQ-137 enabled but not calibrated; ammonia will not be sent.");
    return false;
  }

  *outPpm = ppm;
  return true;
}

static bool sendSensorData(const SoilReading& soil, const float* ammoniaPpm = nullptr) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi not connected; transmission skipped.");
    return false;
  }

  if (!isHttpUrl(API_URL_VALUE) && !isHttpsUrl(API_URL_VALUE)) {
    Serial.println("Invalid API_URL_VALUE (must start with http:// or https://).");
    return false;
  }

  WiFiClient plainClient;
  WiFiClientSecure secureClient;
  HTTPClient http;
  bool began = false;

  if (isHttpsUrl(API_URL_VALUE)) {
    secureClient.setTimeout(HTTP_TIMEOUT_MS / 1000);
    secureClient.setCACert(ROOT_CA); // Real certificate validation.
    began = http.begin(secureClient, API_URL_VALUE);
  } else {
    // For local LAN testing only (http://...).
    plainClient.setTimeout(HTTP_TIMEOUT_MS / 1000);
    began = http.begin(plainClient, API_URL_VALUE);
  }

  if (!began) {
    Serial.println("HTTP begin failed.");
    return false;
  }

  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY_VALUE); // Must match server DEVICE_API_KEY

  StaticJsonDocument<384> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["temperature"] = soil.temperature;
  doc["moisture"] = soil.moisture;
  doc["ec"] = soil.ec;
  doc["ph"] = soil.ph;
  doc["nitrogen"] = soil.nitrogen;
  doc["phosphorus"] = soil.phosphorus;
  doc["potassium"] = soil.potassium;

  // Optional: only include when a calibrated MQ-137 ppm value is available.
  if (ammoniaPpm != nullptr && isfinite(*ammoniaPpm)) {
    doc["ammonia"] = *ammoniaPpm;
  }

  String payload;
  serializeJson(doc, payload);

  Serial.print("POST ");
  Serial.println(API_URL_VALUE);
  Serial.print("Payload: ");
  Serial.println(payload);

  int httpCode = http.POST(payload);
  String response = http.getString();
  http.end();

  Serial.print("HTTP status: ");
  Serial.println(httpCode);
  if (response.length() > 0) {
    Serial.print("Response: ");
    Serial.println(response);
  }

  // Only a 2xx response counts as successful transmission.
  return httpCode >= 200 && httpCode < 300;
}

static void printReading(const SoilReading& soil, const float* ammoniaPpm) {
  Serial.println("---- Soil reading ----");
  Serial.print("Temperature (C): "); Serial.println(soil.temperature, 2);
  Serial.print("Moisture (%):    "); Serial.println(soil.moisture, 2);
  Serial.print("EC (uS/cm):      "); Serial.println(soil.ec, 2);
  Serial.print("pH:              "); Serial.println(soil.ph, 2);
  Serial.print("Nitrogen (mg/kg):"); Serial.println(soil.nitrogen, 2);
  Serial.print("Phosphorus:      "); Serial.println(soil.phosphorus, 2);
  Serial.print("Potassium:       "); Serial.println(soil.potassium, 2);
  if (ammoniaPpm != nullptr && isfinite(*ammoniaPpm)) {
    Serial.print("Ammonia (ppm):   "); Serial.println(*ammoniaPpm, 2);
  } else {
    Serial.println("Ammonia (ppm):   (not available / not sent)");
  }
  Serial.println("----------------------");
}

void setup() {
  Serial.begin(115200);
  delay(300);

  RS485Serial.begin(RS485_BAUD, SERIAL_8N1, RS485_RX_PIN, RS485_TX_PIN);
  delay(200);

  if (MQ137_ENABLED) {
    analogReadResolution(12);
    // MQ-137 needs warm-up and calibration before any ppm value is trustworthy.
    Serial.println("MQ-137 enabled: ensure warm-up and calibration before use.");
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.println("Hairc2Harvest ESP32 starting...");
  printWiFiStatus();
}

void loop() {
  connectWiFiIfNeeded();

  if (millis() - lastSendMs < SEND_INTERVAL_MS) {
    delay(10);
    return;
  }
  lastSendMs = millis();

  SoilReading soil = readSoilSensor();
  if (!soil.valid) {
    Serial.println("Failed to read RS485 soil sensor; no data sent.");
    return;
  }

  float ammoniaPpm = NAN;
  float* ammoniaPtr = nullptr;
  if (readAmmoniaPpm(&ammoniaPpm)) {
    ammoniaPtr = &ammoniaPpm;
  }

  printReading(soil, ammoniaPtr);

  bool ok = sendSensorData(soil, ammoniaPtr);
  if (ok) {
    Serial.println("Transmission successful (server stored the reading).");
  } else {
    Serial.println("Transmission failed.");
  }
}
