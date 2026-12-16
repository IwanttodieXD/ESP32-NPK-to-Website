/**
 * Hairc2Harvest - HTTP upload helper for the existing ESP32 NPK firmware.
 *
 * This is NOT a replacement for your working RS485 reading code.
 * Copy the helper functions into your existing .ino file and call sendSensorData(...)
 * after you have read the seven values from the 7-in-1 RS485 soil sensor.
 *
 * Keep your existing secrets.h file and its definitions:
 *   API_URL_VALUE
 *   DEVICE_API_KEY_VALUE
 *
 * The ammonia field is OPTIONAL. Only pass a value after the MQ-137 is installed
 * and calibrated. Never send raw ADC voltage as ammonia ppm.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "secrets.h"

const char* DEVICE_ID = "ESP32-001";

// Paste the root CA certificate of your deployed HTTPS endpoint here.
// Do NOT use client.setInsecure() in production.
const char* ROOT_CA = R"-----BEGIN CERTIFICATE-----
PASTE_ROOT_CA_CERTIFICATE_HERE
-----END CERTIFICATE-----";

/**
 * Sends the seven NPK readings. Pass ammoniaPpm = nullptr while the MQ-137 is absent.
 * Returns true only when the server answers with a 2xx success response.
 */
bool sendSensorData(
  float temperature,
  float moisture,
  float ec,
  float ph,
  float nitrogen,
  float phosphorus,
  float potassium,
  float* ammoniaPpm = nullptr
) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi not connected; transmission skipped.");
    return false;
  }

  WiFiClientSecure client;
  client.setCACert(ROOT_CA);       // real certificate validation
  client.setTimeout(10000);

  HTTPClient http;
  http.begin(client, API_URL_VALUE);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY_VALUE); // same key as server DEVICE_API_KEY

  StaticJsonDocument<384> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["temperature"] = temperature;
  doc["moisture"] = moisture;
  doc["ec"] = ec;
  doc["ph"] = ph;
  doc["nitrogen"] = nitrogen;
  doc["phosphorus"] = phosphorus;
  doc["potassium"] = potassium;

  // Optional: only when a calibrated MQ-137 reading is actually available.
  if (ammoniaPpm != nullptr) {
    doc["ammonia"] = *ammoniaPpm;
  }

  String payload;
  serializeJson(doc, payload);

  int httpCode = http.POST(payload);
  String response = http.getString();
  http.end();

  Serial.print("HTTP status: ");
  Serial.println(httpCode);
  Serial.println(response);

  // Only a successful server response counts as a successful transmission.
  return httpCode >= 200 && httpCode < 300;
}

void loop() {
  // Read your 7-in-1 RS485 sensor here with your existing, working firmware.
  // Example placeholder values are intentionally NOT included in this helper.

  // bool ok = sendSensorData(temperature, moisture, ec, ph,
  //                          nitrogen, phosphorus, potassium);
  // If ok == true, the backend stored the reading.
  delay(15000);
}
