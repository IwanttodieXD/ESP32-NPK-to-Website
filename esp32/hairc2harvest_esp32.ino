
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <HTTPClient.h>
#include <math.h>
#include <secrets.h>

// =====================================================
// HAIRC2HARVEST
// ESP32 + 7-in-1 RS485 NPK SENSOR
// Existing Wi-Fi portal and API retained.
// Updated backend JSON fields and validation.
// =====================================================

// Wi-Fi setup hotspot
const char* AP_SSID = "ESP32-Setup";
const char* AP_PASSWORD = "12345678";

// Backend credentials remain in secrets.h
const char* API_URL = API_URL_VALUE;
const char* DEVICE_API_KEY = DEVICE_API_KEY_VALUE;
const char* DEVICE_ID = "ESP32-001";

// Automatic-direction TTL-to-RS485 converter
// ESP32 GPIO16 (RX2) <- converter RXD
// ESP32 GPIO17 (TX2) -> converter TXD
// No DE/RE pins required.
static const int RS485_RX_PIN = 16;
static const int RS485_TX_PIN = 17;

static const uint32_t MODBUS_BAUD = 4800;
static const uint8_t MODBUS_SLAVE_ID = 1;

// Sensor registers: 0x0000 through 0x0006
static const uint16_t SENSOR_START_REGISTER = 0x0000;
static const uint16_t SENSOR_REGISTER_COUNT = 7;

// Timing
const unsigned long SEND_INTERVAL_MS = 10000;
const unsigned long WIFI_TIMEOUT_MS = 15000;
const unsigned long MODBUS_TIMEOUT_MS = 2000;

// Web server
WebServer server(80);
DNSServer dnsServer;
HardwareSerial RS485(2);

const byte DNS_PORT = 53;

// Wi-Fi state
bool connecting = false;
bool wifiWasConnected = false;

unsigned long connectionStartTime = 0;
unsigned long lastSendTime = 0;

String attemptedSSID = "";
String connectionMessage = "";

// =====================================================
// SENSOR DATA
// =====================================================

struct SoilReadings {
  float moisture = NAN;
  float temperatureC = NAN;
  uint16_t conductivity = 0;
  float pH = NAN;

  uint16_t nitrogenRegister = 0;
  uint16_t phosphorusRegister = 0;
  uint16_t potassiumRegister = 0;

  bool valid = false;
  unsigned long lastReadMs = 0;
} soil;

// =====================================================
// MODBUS CRC16
// =====================================================

uint16_t modbusCRC16(const uint8_t* data, size_t length) {
  uint16_t crc = 0xFFFF;

  for (size_t pos = 0; pos < length; pos++) {
    crc ^= (uint16_t)data[pos];

    for (uint8_t i = 0; i < 8; i++) {
      if (crc & 0x0001) {
        crc >>= 1;
        crc ^= 0xA001;
      } else {
        crc >>= 1;
      }
    }
  }

  return crc;
}

// =====================================================
// MODBUS HOLDING REGISTER READ
// =====================================================

bool readHoldingRegisters(
  uint8_t slave,
  uint16_t startAddress,
  uint16_t quantity,
  uint16_t* values
) {
  if (quantity == 0 || quantity > 20) {
    return false;
  }

  uint8_t request[8];

  request[0] = slave;
  request[1] = 0x03;
  request[2] = highByte(startAddress);
  request[3] = lowByte(startAddress);
  request[4] = highByte(quantity);
  request[5] = lowByte(quantity);

  uint16_t crc = modbusCRC16(request, 6);

  request[6] = lowByte(crc);
  request[7] = highByte(crc);

  while (RS485.available()) {
    RS485.read();
  }

  Serial.printf(
    "Sending Modbus request: slave=%u, function=0x03, start=0x%04X, quantity=%u\n",
    slave,
    startAddress,
    quantity
  );

  RS485.write(request, sizeof(request));
  RS485.flush();

  const size_t expectedLength = 5 + (quantity * 2);

  uint8_t response[64];
  size_t received = 0;

  unsigned long started = millis();
  unsigned long lastByteAt = started;

  while (
    millis() - started < MODBUS_TIMEOUT_MS &&
    received < sizeof(response)
  ) {
    while (RS485.available() && received < sizeof(response)) {
      response[received++] = (uint8_t)RS485.read();
      lastByteAt = millis();
    }

    if (received >= expectedLength) {
      break;
    }

    if (received > 0 && millis() - lastByteAt >= 50) {
      break;
    }

    delay(1);
  }

  Serial.printf(
    "Received %u byte(s); expected normal response: %u bytes\n",
    (unsigned)received,
    (unsigned)expectedLength
  );

  if (received > 0) {
    Serial.print("Raw response bytes: ");

    for (size_t i = 0; i < received; i++) {
      if (response[i] < 0x10) Serial.print('0');

      Serial.print(response[i], HEX);
      Serial.print(' ');
    }

    Serial.println();
  }

  // Modbus exception response
  if (
    received == 5 &&
    response[0] == slave &&
    response[1] == 0x83
  ) {
    Serial.printf(
      "Modbus exception response. Exception code: 0x%02X\n",
      response[2]
    );

    uint16_t exceptionCRC =
      (uint16_t)response[3] |
      ((uint16_t)response[4] << 8);

    if (modbusCRC16(response, 3) != exceptionCRC) {
      Serial.println("Exception response CRC is invalid.");
    }

    return false;
  }

  if (received != expectedLength) {
    Serial.printf(
      "Modbus timeout/length error: received %u of %u bytes\n",
      (unsigned)received,
      (unsigned)expectedLength
    );

    return false;
  }

  if (
    response[0] != slave ||
    response[1] != 0x03 ||
    response[2] != quantity * 2
  ) {
    Serial.println("Modbus response header/byte-count mismatch.");
    return false;
  }

  uint16_t receivedCRC =
    (uint16_t)response[received - 2] |
    ((uint16_t)response[received - 1] << 8);

  uint16_t calculatedCRC =
    modbusCRC16(response, received - 2);

  if (receivedCRC != calculatedCRC) {
    Serial.println("Modbus CRC error. Check A/B wiring and signal quality.");
    return false;
  }

  Serial.print("Raw Modbus response: ");

  for (size_t i = 0; i < received; i++) {
    if (response[i] < 0x10) Serial.print('0');

    Serial.print(response[i], HEX);
    Serial.print(' ');
  }

  Serial.println();

  for (uint16_t i = 0; i < quantity; i++) {
    size_t index = 3 + (i * 2);

    values[i] =
      ((uint16_t)response[index] << 8) |
      response[index + 1];
  }

  return true;
}

// =====================================================
// SENSOR READING
// =====================================================

bool readSoilSensor() {
  uint16_t registers[SENSOR_REGISTER_COUNT];

  if (
    !readHoldingRegisters(
      MODBUS_SLAVE_ID,
      SENSOR_START_REGISTER,
      SENSOR_REGISTER_COUNT,
      registers
    )
  ) {
    soil.valid = false;

    Serial.println("NPK read failed. No new values will be uploaded.");

    return false;
  }

  // Provisional decoding based on the previously discussed
  // register layout. Verify actual NPK register behavior
  // against the sensor manual.

  soil.moisture = registers[0] / 10.0f;

  soil.temperatureC =
    (int16_t)registers[1] / 10.0f;

  soil.conductivity = registers[2];

  soil.pH = registers[3] / 10.0f;

  soil.nitrogenRegister = registers[4];
  soil.phosphorusRegister = registers[5];
  soil.potassiumRegister = registers[6];

  soil.valid = true;
  soil.lastReadMs = millis();

  Serial.println("\n--- RAW REGISTER VALUES ---");

  for (uint8_t i = 0; i < SENSOR_REGISTER_COUNT; i++) {
    Serial.printf(
      "Register %u (0x%04X): %u / 0x%04X\n",
      i,
      SENSOR_START_REGISTER + i,
      registers[i],
      registers[i]
    );
  }

  Serial.println("\n--- DECODED SENSOR VALUES ---");

  Serial.printf("Moisture: %.1f %%\n", soil.moisture);
  Serial.printf("Temperature: %.1f C\n", soil.temperatureC);
  Serial.printf("EC: %u\n", soil.conductivity);
  Serial.printf("pH: %.1f\n", soil.pH);

  Serial.printf("N register: %u\n", soil.nitrogenRegister);
  Serial.printf("P register: %u\n", soil.phosphorusRegister);
  Serial.printf("K register: %u\n", soil.potassiumRegister);

  return true;
}

// =====================================================
// SENSOR VALIDATION
// =====================================================

bool validateSoilReadings() {
  bool valid =
    isfinite(soil.temperatureC) &&
    isfinite(soil.moisture) &&
    isfinite((float)soil.conductivity) &&
    isfinite(soil.pH);

  if (!valid) {
    Serial.println("\nERROR: Invalid sensor reading detected.");

    Serial.printf("Temperature: %.2f\n", soil.temperatureC);
    Serial.printf("Moisture: %.2f\n", soil.moisture);
    Serial.printf("EC: %u\n", soil.conductivity);
    Serial.printf("pH: %.2f\n", soil.pH);

    Serial.println("Upload skipped because one or more values are not finite.");

    return false;
  }

  return true;
}

// =====================================================
// WI-FI PORTAL HTML
// =====================================================

String getWiFiForm(String message = "") {
  String html = R"rawliteral(
<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ESP32 Wi-Fi Setup</title>
<style>
body{font-family:Arial;background:#f2f4f7;margin:0;padding:20px}
.container{max-width:400px;margin:50px auto;background:white;padding:25px;border-radius:12px;box-shadow:0 3px 12px #0001}
input,button{width:100%;padding:12px;margin:10px 0;box-sizing:border-box;border-radius:6px}
input{border:1px solid #ccc}
button{background:#2563eb;color:white;border:0}
.error{background:#fee2e2;color:#991b1b;padding:10px;border-radius:6px}
</style></head><body><div class="container">
<h2>ESP32 Wi-Fi Setup</h2>
<p>Connect your ESP32 to your Wi-Fi network.</p>
)rawliteral";

  if (message.length()) {
    html += "<div class='error'>" + message + "</div>";
  }

  html += R"rawliteral(
<form action="/connect" method="POST">
<label>Wi-Fi Name (SSID)</label>
<input type="text" name="ssid" placeholder="Enter Wi-Fi name" required>
<label>Wi-Fi Password</label>
<input type="password" name="password" placeholder="Enter Wi-Fi password" required>
<button type="submit">Connect</button>
</form>
<p style="color:#666;text-align:center;font-size:13px">
ESP32 Wireless Setup Portal
</p>
</div></body></html>)rawliteral";

  return html;
}

// =====================================================
// CAPTIVE PORTAL
// =====================================================

void handleCaptivePortal() {
  server.sendHeader(
    "Location",
    "http://" + WiFi.softAPIP().toString() + "/",
    true
  );

  server.send(302, "text/plain", "");
}

// =====================================================
// ROOT PAGE
// =====================================================

void handleRoot() {
  if (WiFi.status() == WL_CONNECTED) {
    server.sendHeader("Location", "/status");
    server.send(302, "text/plain", "");

    return;
  }

  server.send(
    200,
    "text/html",
    getWiFiForm(connectionMessage)
  );
}

// =====================================================
// CONNECT TO WI-FI
// =====================================================

void handleConnect() {
  if (connecting) {
    server.send(
      409,
      "text/html",
      getWiFiForm("A connection attempt is already in progress.")
    );

    return;
  }

  String ssid = server.arg("ssid");
  String password = server.arg("password");

  ssid.trim();

  if (!ssid.length()) {
    server.send(
      400,
      "text/html",
      getWiFiForm("Please enter a Wi-Fi network name.")
    );

    return;
  }

  if (!password.length()) {
    server.send(
      400,
      "text/html",
      getWiFiForm("Password is required.")
    );

    return;
  }

  attemptedSSID = ssid;
  connectionMessage = "";
  wifiWasConnected = false;

  WiFi.mode(WIFI_AP_STA);
  WiFi.disconnect(false, false);

  delay(100);

  WiFi.begin(
    ssid.c_str(),
    password.c_str()
  );

  connecting = true;
  connectionStartTime = millis();

  server.send(
    200,
    "text/html",
    R"rawliteral(
<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="2;url=/result">
<title>Connecting</title>
</head>
<body style="font-family:Arial;text-align:center;padding:40px">
<h2>Connecting to Wi-Fi...</h2>
<p>Please wait.</p>
<a href="/result">Check status</a>
</body></html>
)rawliteral"
  );
}

// =====================================================
// CONNECTION RESULT
// =====================================================

void handleResult() {
  if (connecting) {
    server.send(
      200,
      "text/html",
      R"rawliteral(
<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="2">
</head>
<body style="font-family:Arial;text-align:center;padding:40px">
<h2>Still connecting...</h2>
<p>Please wait.</p>
</body></html>
)rawliteral"
    );

    return;
  }

  if (WiFi.status() == WL_CONNECTED) {
    server.sendHeader("Location", "/status");
    server.send(302, "text/plain", "");

    return;
  }

  server.send(
    200,
    "text/html",
    getWiFiForm(connectionMessage)
  );
}

// =====================================================
// INTERNET CONNECTION CHECK
// =====================================================

bool checkInternet() {
  if (WiFi.status() != WL_CONNECTED) {
    return false;
  }

  HTTPClient http;

  http.setConnectTimeout(1000);
  http.setTimeout(1000);

  http.begin(
    "http://connectivitycheck.gstatic.com/generate_204"
  );

  int code = http.GET();

  http.end();

  return code == 204;
}

// =====================================================
// SENSOR STATUS HTML
// =====================================================

String soilStatusHTML() {
  if (!soil.valid) {
    return "<p>Sensor: <b>Waiting for valid Modbus reading</b></p>";
  }

  String s;

  s += "<p>Soil moisture: " + String(soil.moisture, 1) + " %</p>";
  s += "<p>Soil temperature: " + String(soil.temperatureC, 1) + " C</p>";
  s += "<p>Conductivity: " + String(soil.conductivity) + " uS/cm</p>";
  s += "<p>Soil pH: " + String(soil.pH, 1) + "</p>";

  s += "<p>N register: " + String(soil.nitrogenRegister) + "</p>";
  s += "<p>P register: " + String(soil.phosphorusRegister) + "</p>";
  s += "<p>K register: " + String(soil.potassiumRegister) + "</p>";

  s += "<small>N/P/K are displayed as raw register values until their live measurement behavior is confirmed.</small>";

  return s;
}

// =====================================================
// STATUS PAGE
// =====================================================

void handleStatus() {
  if (WiFi.status() != WL_CONNECTED) {
    server.sendHeader("Location", "/");
    server.send(302, "text/plain", "");

    return;
  }

  bool internet = checkInternet();

  String html = R"rawliteral(
<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="15">
<title>ESP32 Status</title>
<style>
body{font-family:Arial;background:#f2f4f7;padding:20px}
.box{max-width:420px;margin:30px auto;background:white;padding:24px;border-radius:12px}
button{width:100%;padding:12px;background:#dc2626;color:white;border:0;border-radius:6px;margin-top:16px}
</style>
</head><body><div class="box">
<h2>Wi-Fi Connection Status</h2>
<p><b>Wi-Fi:</b> Connected</p>
<p><b>Network:</b>
)rawliteral";

  html += WiFi.SSID();

  html += "</p><p><b>IP:</b> " + WiFi.localIP().toString() + "</p>";

  html += "<p><b>Internet:</b> ";

  html += internet ? "Connected" : "No Internet";

  html += "</p><hr><h3>NPK Soil Sensor</h3>";

  html += soilStatusHTML();

  html += R"rawliteral(
<form action="/disconnect" method="POST">
<button type="submit">Disconnect Wi-Fi</button>
</form>
</div></body></html>
)rawliteral";

  server.send(200, "text/html", html);
}

// =====================================================
// DISCONNECT WI-FI
// =====================================================

void handleDisconnect() {
  WiFi.disconnect(false, false);

  connecting = false;
  wifiWasConnected = false;
  connectionMessage = "";

  WiFi.mode(WIFI_AP_STA);

  server.sendHeader("Location", "/");
  server.send(303, "text/plain", "Disconnected");
}

// =====================================================
// START WEB SERVER
// =====================================================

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

  server.on("/generate_204", HTTP_GET, handleCaptivePortal);
  server.on("/gen_204", HTTP_GET, handleCaptivePortal);

  server.on("/hotspot-detect.html", HTTP_GET, handleCaptivePortal);

  server.on(
    "/library/test/success.html",
    HTTP_GET,
    handleCaptivePortal
  );

  server.on("/connecttest.txt", HTTP_GET, handleCaptivePortal);
  server.on("/ncsi.txt", HTTP_GET, handleCaptivePortal);
  server.on("/redirect", HTTP_GET, handleCaptivePortal);

  server.onNotFound(handleCaptivePortal);

  server.begin();

  Serial.println("\nESP32 Setup Hotspot Started!");

  Serial.printf("Hotspot: %s\n", AP_SSID);

  Serial.printf(
    "Hotspot IP: %s\n",
    apIP.toString().c_str()
  );
}

// =====================================================
// BACKEND UPLOAD
// =====================================================

void sendSoilReadings() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Upload skipped: Wi-Fi is not connected.");

    return;
  }

  if (!soil.valid) {
    Serial.println("Upload skipped: no valid sensor reading.");

    return;
  }

  // Validate all floating-point sensor readings.
  if (!validateSoilReadings()) {
    return;
  }

  HTTPClient http;

  http.setConnectTimeout(2000);
  http.setTimeout(2000);

  http.begin(API_URL);

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY);

  // EXACT BACKEND REQUIRED FIELD NAMES
  String payload = "{";

  payload += "\"deviceId\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"temperature\":" + String(soil.temperatureC, 1) + ",";
  payload += "\"moisture\":" + String(soil.moisture, 1) + ",";
  payload += "\"ec\":" + String(soil.conductivity) + ",";
  payload += "\"ph\":" + String(soil.pH, 1) + ",";
  payload += "\"nitrogen\":" + String(soil.nitrogenRegister) + ",";
  payload += "\"phosphorus\":" + String(soil.phosphorusRegister) + ",";
  payload += "\"potassium\":" + String(soil.potassiumRegister);

  payload += "}";

  Serial.println("\nUploading Hairc2Harvest readings...");
  Serial.println("JSON payload:");
  Serial.println(payload);

  int httpCode = http.POST(payload);

  if (httpCode > 0) {
    Serial.printf(
      "Backend HTTP response: %d\n",
      httpCode
    );

    String response = http.getString();

    Serial.println("Backend response:");
    Serial.println(response);
  } else {
    Serial.print("Backend upload failed: ");

    Serial.println(
      http.errorToString(httpCode)
    );
  }

  http.end();
}

// =====================================================
// WI-FI CONNECTION STATE
// =====================================================

void updateWiFiConnection() {
  if (connecting) {
    if (WiFi.status() == WL_CONNECTED) {
      connecting = false;
      wifiWasConnected = true;
      connectionMessage = "";

      Serial.println("\nWi-Fi Connected!");

      Serial.printf(
        "Router: %s\n",
        WiFi.SSID().c_str()
      );

      Serial.printf(
        "IP: %s\n",
        WiFi.localIP().toString().c_str()
      );

    } else if (
      millis() - connectionStartTime >= WIFI_TIMEOUT_MS
    ) {
      connecting = false;

      WiFi.disconnect(false, false);

      connectionMessage =
        "Unable to connect. Check your Wi-Fi password, network name, and signal.";

      Serial.println("Wi-Fi connection timed out.");
    }
  }

  if (
    wifiWasConnected &&
    WiFi.status() != WL_CONNECTED
  ) {
    wifiWasConnected = false;

    Serial.println("Router Wi-Fi disconnected.");
  }
}

// =====================================================
// SETUP
// =====================================================

void setup() {
  Serial.begin(115200);

  delay(800);

  Serial.println("\nStarting Hairc2Harvest NPK IoT System...");

  // Automatic-direction RS485 converter.
  RS485.begin(
    MODBUS_BAUD,
    SERIAL_8N1,
    RS485_RX_PIN,
    RS485_TX_PIN
  );

  Serial.printf(
    "Modbus UART2 started: %lu baud, 8N1, slave ID %u\n",
    (unsigned long)MODBUS_BAUD,
    MODBUS_SLAVE_ID
  );

  Serial.printf(
    "Modbus function: 0x03, start register: 0x%04X, register count: %u\n",
    SENSOR_START_REGISTER,
    SENSOR_REGISTER_COUNT
  );

  Serial.printf(
    "Expected response length: %u bytes; response timeout: %lu ms\n",
    5 + (SENSOR_REGISTER_COUNT * 2),
    MODBUS_TIMEOUT_MS
  );

  Serial.println(
    "Test configuration: 4800 baud, slave 1, function 0x03, start 0x0000, 7 registers."
  );

  Serial.println(
    "Converter mode: automatic direction (no DE/RE GPIO)"
  );

  startWebServer();

  Serial.println("System Ready!");
}

// =====================================================
// MAIN LOOP
// =====================================================

void loop() {
  dnsServer.processNextRequest();

  server.handleClient();

  updateWiFiConnection();

  // Read sensor every 10 seconds, even without router Wi-Fi.
  if (millis() - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = millis();

    if (readSoilSensor()) {
      if (
        WiFi.status() == WL_CONNECTED &&
        !connecting
      ) {
        sendSoilReadings();
      } else {
        Serial.println("Sensor reading obtained, but upload skipped: Wi-Fi unavailable.");
      }
    }
  }
}
