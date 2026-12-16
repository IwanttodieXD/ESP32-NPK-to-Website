#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include "secrets.h"

// ==========================================
// CONFIGURATION
// ==========================================

// ESP32 hotspot (setup portal)
const char* AP_SSID = "ESP32-Setup";
const char* AP_PASSWORD = "12345678";

// Backend API (values live in secrets.h, which is gitignored)
// Keep existing macro names: API_URL_VALUE and DEVICE_API_KEY_VALUE
const char* API_URL = API_URL_VALUE;
const char* DEVICE_API_KEY = DEVICE_API_KEY_VALUE;
const char* DEVICE_ID = "ESP32-001"; // Must match server DEVICE_ID

// RS485 (MAX3485 / TTL-to-RS485 module)
// Wiring matching the user's current TTL-to-RS485 module connection:
//   ESP32 GPIO16 <-> TTL module TXD
//   ESP32 GPIO17 <-> TTL module RXD
//   ESP32 GPIO4  -> DE and RE (tied together)
//   A/B -> sensor A/B
//
// HardwareSerial.begin(rx, tx): software RX is the GPIO connected to module TXD,
// and software TX is the GPIO connected to module RXD.
#define RS485_RX_PIN 16  // ESP32 RX (Serial2) == TTL module TXD
#define RS485_TX_PIN 17  // ESP32 TX (Serial2) == TTL module RXD
#define RS485_DE_RE_PIN 4
#define RS485_BAUD 4800          // Common: 4800 or 9600 (check sensor datasheet)
#define SENSOR_ADDR 0x01
#define MODBUS_FUNC 0x03         // 0x03 Read Holding Registers (some sensors use 0x04)
#define REG_START 0x0000
#define REG_COUNT 7              // moisture, temperature, ec, ph, nitrogen, phosphorus, potassium

// Default scaling for a common JXCT-style 7-in-1 RS485 soil sensor.
// Confirm register order/scaling with your sensor datasheet.
static const float MOISTURE_SCALE = 0.1f;   // %RH
static const float TEMP_SCALE     = 0.1f;   // deg C
static const float EC_SCALE       = 1.0f;   // uS/cm
static const float PH_SCALE       = 0.1f;   // pH
static const float N_SCALE        = 1.0f;   // mg/kg
static const float P_SCALE        = 1.0f;   // mg/kg
static const float K_SCALE        = 1.0f;   // mg/kg

// Timing
const unsigned long SEND_INTERVAL_MS = 15000; // 15s matches dashboard/API guidance
const unsigned long WIFI_TIMEOUT_MS = 15000;
const unsigned long HTTP_TIMEOUT_MS = 10000;

// Optional: set your server's root CA for HTTPS production deployments.
// Leave as-is for local HTTP LAN testing.
const char* ROOT_CA = R"-----BEGIN CERTIFICATE-----
PASTE_ROOT_CA_CERTIFICATE_HERE
-----END CERTIFICATE-----";

// ==========================================
// OBJECTS
// ==========================================

WebServer server(80);
DNSServer dnsServer;
HardwareSerial RS485Serial(2);

const byte DNS_PORT = 53;

// ==========================================
// STATE VARIABLES
// ==========================================

bool connecting = false;
bool isWiFiConnected = false;
bool wifiWasConnected = false;

unsigned long connectionStartTime = 0;
unsigned long lastSendTime = 0;

String attemptedSSID = "";
String connectionMessage = "";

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

SoilReading lastReading;
bool hasLastReading = false;
String lastUploadStatus = "No reading sent yet.";

// ==========================================
// HTML SETUP PAGE
// ==========================================

String getWiFiForm(String message = "") {

  String html = R"rawliteral(
  <!DOCTYPE html>
  <html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>ESP32 Wi-Fi Setup</title>

    <style>
      body {
        font-family: Arial;
        background: #f2f4f7;
        margin: 0;
        padding: 20px;
      }

      .container {
        max-width: 400px;
        margin: 60px auto;
        background: white;
        padding: 25px;
        border-radius: 12px;
        box-shadow: 0 3px 12px rgba(0,0,0,0.1);
      }

      h2 {
        text-align: center;
      }

      input {
        width: 100%;
        padding: 12px;
        margin: 10px 0;
        box-sizing: border-box;
        border: 1px solid #ccc;
        border-radius: 6px;
      }

      button {
        width: 100%;
        padding: 12px;
        background: #2563eb;
        color: white;
        border: none;
        border-radius: 6px;
        cursor: pointer;
      }

      .error {
        background: #fee2e2;
        color: #991b1b;
        padding: 10px;
        border-radius: 6px;
        margin-bottom: 12px;
      }

      .info {
        color: #666;
        font-size: 13px;
        text-align: center;
      }
    </style>
  </head>

  <body>
    <div class="container">

      <h2>ESP32 Wi-Fi Setup</h2>

      <p>Connect your ESP32 to your Wi-Fi network.</p>
  )rawliteral";

  if (message.length() > 0) {
    html += "<div class='error'>" + message + "</div>";
  }

  html += R"rawliteral(

      <form action="/connect" method="POST">

        <label>Wi-Fi Name (SSID)</label>
        <input
          type="text"
          name="ssid"
          placeholder="Enter Wi-Fi name"
          required
        >

        <label>Wi-Fi Password</label>
        <input
          type="password"
          name="password"
          placeholder="Enter Wi-Fi password"
          required
        >

        <button type="submit">Connect</button>

      </form>

      <p class="info">
        Hairc2Harvest NPK Sensor Setup Portal
      </p>

    </div>
  </body>
  </html>

  )rawliteral";

  return html;
}

// ==========================================
// CAPTIVE PORTAL
// ==========================================

void handleCaptivePortal() {

  String redirectURL =
    "http://" + WiFi.softAPIP().toString() + "/";

  server.sendHeader("Location", redirectURL, true);
  server.send(302, "text/plain", "");
}

// ==========================================
// ROOT PAGE
// ==========================================

void handleRoot() {

  if (isWiFiConnected) {
    server.sendHeader("Location", "/status");
    server.send(302, "text/plain", "");
    return;
  }

  server.send(200, "text/html", getWiFiForm());
}

// ==========================================
// START WIFI CONNECTION
// ==========================================

void handleConnect() {

  if (connecting) {
    server.send(409, "text/html",
      getWiFiForm("A Wi-Fi connection attempt is already in progress."));
    return;
  }

  String ssid = server.arg("ssid");
  String password = server.arg("password");

  ssid.trim();

  // Validate SSID
  if (ssid.length() == 0) {
    server.send(400, "text/html",
      getWiFiForm("Please enter a Wi-Fi network name."));
    return;
  }

  // Password is mandatory
  if (password.length() == 0) {
    server.send(400, "text/html",
      getWiFiForm("Password is required."));
    return;
  }

  attemptedSSID = ssid;
  connectionMessage = "";

  isWiFiConnected = false;
  wifiWasConnected = false;

  // Keep hotspot active while connecting
  WiFi.mode(WIFI_AP_STA);

  // Disconnect previous router connection
  WiFi.disconnect(false, false);

  delay(100);

  // Start connection without waiting
  WiFi.begin(ssid.c_str(), password.c_str());

  connecting = true;
  connectionStartTime = millis();

  connectionMessage = "";

  server.send(200, "text/html", R"rawliteral(
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta http-equiv="refresh" content="3;url=/result">
      <title>Connecting...</title>
      <style>
        body {
          font-family: Arial;
          text-align: center;
          padding: 50px 20px;
          background: #f2f4f7;
        }
        .box {
          background: white;
          padding: 25px;
          border-radius: 12px;
          max-width: 400px;
          margin: auto;
        }
      </style>
    </head>
    <body>
      <div class="box">
        <h2>Connecting to Wi-Fi...</h2>
        <p>Please wait while your ESP32 connects.</p>
        <p>Do not close this page.</p>
        <p><a href="/result">Check connection status</a></p>
      </div>
    </body>
    </html>
  )rawliteral");
}

// ==========================================
// CONNECTION RESULT PAGE
// ==========================================

void handleResult() {

  if (connecting) {

    server.send(200, "text/html", R"rawliteral(
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta http-equiv="refresh" content="2">
        <title>Connecting</title>
      </head>
      <body style="font-family:Arial;text-align:center;padding:40px">
        <h2>Still connecting...</h2>
        <p>Please wait.</p>
      </body>
      </html>
    )rawliteral");

    return;
  }

  if (isWiFiConnected) {

    server.sendHeader("Location", "/status");
    server.send(302, "text/plain", "");

    return;
  }

  server.send(200, "text/html",
    getWiFiForm(connectionMessage));
}

// ==========================================
// INTERNET CONNECTION CHECK
// ==========================================

bool checkInternet() {

  if (!isWiFiConnected || WiFi.status() != WL_CONNECTED) {
    return false;
  }

  HTTPClient http;

  // Short timeout: a network without internet should not stall the page.
  http.setConnectTimeout(1000);
  http.setTimeout(1000);

  http.begin(
    "http://connectivitycheck.gstatic.com/generate_204"
  );

  int httpCode = http.GET();
  http.end();

  return httpCode == 204;
}

// ==========================================
// CONFIRMATION / STATUS PAGE
// ==========================================

void handleStatus() {

  if (!isWiFiConnected || WiFi.status() != WL_CONNECTED) {

    server.sendHeader("Location", "/");
    server.send(302, "text/plain", "");

    return;
  }

  String ssid = WiFi.SSID();
  String ip = WiFi.localIP().toString();

  bool internet = checkInternet();

  String html = R"rawliteral(
  <!DOCTYPE html>
  <html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>ESP32 Connected</title>

    <style>
      body {
        font-family: Arial;
        background: #f2f4f7;
        padding: 20px;
      }

      .container {
        max-width: 460px;
        margin: 40px auto;
        background: white;
        padding: 25px;
        border-radius: 12px;
        box-shadow: 0 3px 12px rgba(0,0,0,0.1);
      }

      .connected {
        color: #16a34a;
        font-weight: bold;
      }

      .disconnected {
        color: #dc2626;
        font-weight: bold;
      }

      button {
        width: 100%;
        padding: 12px;
        background: #dc2626;
        color: white;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        margin-top: 20px;
      }

      .item {
        padding: 10px 0;
        border-bottom: 1px solid #eee;
        word-break: break-word;
      }

      .muted {
        color: #666;
        font-size: 13px;
      }
    </style>
  </head>

  <body>
    <div class="container">

      <h2>Wi-Fi Connection Status</h2>

      <p class="connected">Successfully connected!</p>
  )rawliteral";

  html += "<div class='item'><b>Wi-Fi Name:</b><br>" + ssid + "</div>";
  html += "<div class='item'><b>IP Address:</b><br>" + ip + "</div>";

  html += "<div class='item'><b>Internet:</b><br>";
  if (internet) {
    html += "<span class='connected'>Connected</span>";
  } else {
    html += "<span class='disconnected'>No Internet</span>";
  }
  html += "</div>";

  html += "<div class='item'><b>Last upload:</b><br>" + lastUploadStatus + "</div>";

  html += "<div class='item'><b>Last NPK reading:</b><br>";
  if (hasLastReading) {
    html += "Temperature: " + String(lastReading.temperature, 2) + " C<br>";
    html += "Moisture: " + String(lastReading.moisture, 2) + " %<br>";
    html += "EC: " + String(lastReading.ec, 2) + " uS/cm<br>";
    html += "pH: " + String(lastReading.ph, 2) + "<br>";
    html += "Nitrogen: " + String(lastReading.nitrogen, 2) + " mg/kg<br>";
    html += "Phosphorus: " + String(lastReading.phosphorus, 2) + " mg/kg<br>";
    html += "Potassium: " + String(lastReading.potassium, 2) + " mg/kg";
  } else {
    html += "<span class='muted'>No valid sensor reading yet.</span>";
  }
  html += "</div>";

  html += R"rawliteral(

      <form action="/disconnect" method="POST">
        <button type="submit">Disconnect Wi-Fi</button>
      </form>

    </div>
  </body>
  </html>
  )rawliteral";

  server.send(200, "text/html", html);
}

// ==========================================
// DISCONNECT WIFI
// ==========================================

void handleDisconnect() {

  // Reset all application connection states.
  connecting = false;
  isWiFiConnected = false;
  wifiWasConnected = false;
  connectionMessage = "";

  // Disconnect router Wi-Fi but keep the ESP32 setup hotspot active.
  WiFi.disconnect(false, false);
  WiFi.mode(WIFI_AP_STA);

  Serial.println();
  Serial.println("Router Wi-Fi disconnected.");
  Serial.println("Connection state: NOT CONNECTED");

  server.sendHeader("Location", "/");
  server.send(303, "text/plain", "Disconnected");
}

// ==========================================
// WEB SERVER SETUP
// ==========================================

void startWebServer() {

  WiFi.mode(WIFI_AP_STA);

  WiFi.softAP(
    AP_SSID,
    AP_PASSWORD
  );

  IPAddress apIP = WiFi.softAPIP();

  dnsServer.start(
    DNS_PORT,
    "*",
    apIP
  );

  server.on("/", HTTP_GET, handleRoot);

  server.on("/connect", HTTP_POST, handleConnect);

  server.on("/result", HTTP_GET, handleResult);

  server.on("/status", HTTP_GET, handleStatus);

  server.on("/disconnect", HTTP_POST, handleDisconnect);

  // Captive portal detection endpoints

  server.on("/generate_204", HTTP_GET, handleCaptivePortal);
  server.on("/gen_204", HTTP_GET, handleCaptivePortal);

  server.on("/hotspot-detect.html", HTTP_GET, handleCaptivePortal);

  server.on("/library/test/success.html", HTTP_GET,
    handleCaptivePortal);

  server.on("/connecttest.txt", HTTP_GET, handleCaptivePortal);

  server.on("/ncsi.txt", HTTP_GET, handleCaptivePortal);

  server.on("/redirect", HTTP_GET, handleCaptivePortal);

  server.onNotFound(handleCaptivePortal);

  server.begin();

  Serial.println();
  Serial.println("ESP32 Setup Hotspot Started!");
  Serial.print("Hotspot Name: ");
  Serial.println(AP_SSID);

  Serial.print("Hotspot IP: ");
  Serial.println(apIP);
}

// ==========================================
// RS485 / MODBUS HELPERS (MAX3485)
// ==========================================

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

static void rs485TransmitMode(bool enable) {
  digitalWrite(RS485_DE_RE_PIN, enable ? HIGH : LOW);
  delayMicroseconds(200);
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
  rs485TransmitMode(true);
  RS485Serial.write(frame, sizeof(frame));
  RS485Serial.flush();
  rs485TransmitMode(false);

  const size_t expected = 5 + (size_t)count * 2; // addr, func, byteCount, data..., crc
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

  // Some sensors respond with an exception (function | 0x80).
  if (resp[0] != addr || (resp[1] != func && resp[1] != (uint8_t)(func | 0x80))) {
    Serial.println("RS485 unexpected address/function.");
    return false;
  }
  if (resp[1] == (uint8_t)(func | 0x80)) {
    Serial.print("Modbus exception code: ");
    Serial.println(resp[2]);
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

// ==========================================
// READ NPK SENSOR (RS485)
// ==========================================

SoilReading readSoilSensor() {

  SoilReading r;
  r.moisture = NAN;
  r.temperature = NAN;
  r.ec = NAN;
  r.ph = NAN;
  r.nitrogen = NAN;
  r.phosphorus = NAN;
  r.potassium = NAN;
  r.valid = false;

  uint16_t regs[REG_COUNT] = {0};
  if (!modbusReadRegisters(SENSOR_ADDR, MODBUS_FUNC, REG_START, REG_COUNT, regs)) {
    Serial.println("NPK sensor read failed.");
    return r;
  }

  // Default JXCT-style mapping:
  //   0 moisture, 1 temperature, 2 EC, 3 pH, 4 nitrogen, 5 phosphorus, 6 potassium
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

// ==========================================
// SEND SENSOR DATA TO BACKEND
// ==========================================

static bool isHttpUrl(const char* url) {
  return strncmp(url, "http://", 7) == 0;
}

static bool isHttpsUrl(const char* url) {
  return strncmp(url, "https://", 8) == 0;
}

void sendSensorData() {

  if (!isWiFiConnected || WiFi.status() != WL_CONNECTED) {
    return;
  }

  SoilReading reading = readSoilSensor();

  if (!reading.valid) {
    lastUploadStatus = "Sensor read failed (nothing sent).";
    return;
  }

  lastReading = reading;
  hasLastReading = true;

  if (!isHttpUrl(API_URL) && !isHttpsUrl(API_URL)) {
    Serial.println("Invalid API_URL_VALUE (must start with http:// or https://).");
    lastUploadStatus = "Invalid API URL.";
    return;
  }

  WiFiClient plainClient;
  WiFiClientSecure secureClient;
  HTTPClient http;
  bool began = false;

  if (isHttpsUrl(API_URL)) {
    secureClient.setTimeout(HTTP_TIMEOUT_MS / 1000);
    secureClient.setCACert(ROOT_CA); // Real certificate validation.
    began = http.begin(secureClient, API_URL);
  } else {
    // For local LAN testing only (http://...).
    plainClient.setTimeout(HTTP_TIMEOUT_MS / 1000);
    began = http.begin(plainClient, API_URL);
  }

  if (!began) {
    Serial.println("HTTP begin failed.");
    lastUploadStatus = "HTTP begin failed.";
    return;
  }

  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY); // Must match server DEVICE_API_KEY

  // Payload matches Hairc2Harvest API: 7 required fields, ammonia omitted.
  StaticJsonDocument<384> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["temperature"] = reading.temperature;
  doc["moisture"] = reading.moisture;
  doc["ec"] = reading.ec;
  doc["ph"] = reading.ph;
  doc["nitrogen"] = reading.nitrogen;
  doc["phosphorus"] = reading.phosphorus;
  doc["potassium"] = reading.potassium;
  // Do NOT include "ammonia" until a calibrated MQ-137 ppm value is available.

  String payload;
  serializeJson(doc, payload);

  int httpCode = http.POST(payload);
  String response = http.getString();
  http.end();

  Serial.println();
  Serial.println("NPK Sensor Upload");
  Serial.print("Temperature: "); Serial.println(reading.temperature);
  Serial.print("Moisture: ");    Serial.println(reading.moisture);
  Serial.print("EC: ");          Serial.println(reading.ec);
  Serial.print("pH: ");          Serial.println(reading.ph);
  Serial.print("Nitrogen: ");    Serial.println(reading.nitrogen);
  Serial.print("Phosphorus: ");  Serial.println(reading.phosphorus);
  Serial.print("Potassium: ");   Serial.println(reading.potassium);
  Serial.print("HTTP Status: ");
  Serial.println(httpCode);

  if (httpCode > 0) {
    Serial.println(response);
    if (httpCode >= 200 && httpCode < 300) {
      lastUploadStatus = "OK (HTTP " + String(httpCode) + ")";
    } else {
      lastUploadStatus = "Server error (HTTP " + String(httpCode) + ")";
    }
  } else {
    Serial.println("Backend connection failed.");
    lastUploadStatus = "Backend connection failed.";
  }
}

// ==========================================
// HANDLE WIFI CONNECTION STATE
// ==========================================

void updateWiFiConnection() {

  wl_status_t status = WiFi.status();

  // Wi-Fi connection does not depend on internet access.
  if (status == WL_CONNECTED) {

    if (!isWiFiConnected) {

      Serial.println();
      Serial.println("Wi-Fi Connected!");

      Serial.print("Router: ");
      Serial.println(WiFi.SSID());

      Serial.print("IP: ");
      Serial.println(WiFi.localIP());

      Serial.println("Connection state: CONNECTED");
    }

    isWiFiConnected = true;
    wifiWasConnected = true;
    connecting = false;
    connectionMessage = "";

    return;
  }

  // Not connected to the router.
  isWiFiConnected = false;

  if (wifiWasConnected) {
    Serial.println();
    Serial.println("Router Wi-Fi disconnected.");
    Serial.println("Connection state: NOT CONNECTED");
    wifiWasConnected = false;
  }

  // Stop waiting when the connection timeout is reached.
  if (connecting &&
      millis() - connectionStartTime >= WIFI_TIMEOUT_MS) {

    connecting = false;
    isWiFiConnected = false;
    wifiWasConnected = false;

    WiFi.disconnect(false, false);

    connectionMessage =
      "Unable to connect. Check your Wi-Fi password, "
      "network name, and signal.";

    Serial.println();
    Serial.println("Wi-Fi connection timed out.");
    Serial.println("Connection state: NOT CONNECTED");
  }
}

// ==========================================
// SETUP
// ==========================================

void setup() {

  Serial.begin(115200);

  delay(1000);

  Serial.println();
  Serial.println("Starting ESP32 Hairc2Harvest NPK System...");

  // RS485 / MAX3485 setup
  pinMode(RS485_DE_RE_PIN, OUTPUT);
  rs485TransmitMode(false); // receive mode
  RS485Serial.begin(RS485_BAUD, SERIAL_8N1, RS485_RX_PIN, RS485_TX_PIN);
  delay(200);

  startWebServer();

  Serial.println("System Ready!");
  Serial.println("Connect to ESP32-Setup hotspot to configure Wi-Fi.");
}

// ==========================================
// MAIN LOOP
// ==========================================

void loop() {

  dnsServer.processNextRequest();

  server.handleClient();

  updateWiFiConnection();

  if (isWiFiConnected && !connecting) {

    if (millis() - lastSendTime >=
        SEND_INTERVAL_MS) {

      lastSendTime = millis();

      sendSensorData();
    }
  }
}
