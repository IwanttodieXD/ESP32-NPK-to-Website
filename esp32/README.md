# ESP32 connection (NodeMCU ESP32-S)

## Keep your existing configuration

Your existing `secrets.h` already defines:

```cpp
#define API_URL_VALUE "..."
#define DEVICE_API_KEY_VALUE "..."
```

Do **not** rename or remove these macros. Copy `secrets.example.h` to `secrets.h` only if you do
not already have one, then update:

- `API_URL_VALUE` → `https://<your-project>.vercel.app/api/sensor-data` in production
- `API_URL_VALUE` → `http://<computer-LAN-IP>:3001/api/sensor-data` for local LAN testing
- `DEVICE_API_KEY_VALUE` → the same value as the server's `DEVICE_API_KEY` environment variable

Your current firmware may still point at an older `/api/temperature` endpoint. Change only the URL
value; keep the macro names.

## What the firmware must send

Seven NPK fields are required. Ammonia is optional:

```json
{
  "deviceId": "ESP32-001",
  "temperature": 28.5,
  "moisture": 45.2,
  "ec": 1250,
  "ph": 6.8,
  "nitrogen": 120,
  "phosphorus": 85,
  "potassium": 150
}
```

Send the header `x-api-key: <DEVICE_API_KEY_VALUE>` with every POST. The server generates the
timestamp; the device should not send one.

- `hairc2harvest_esp32.ino` is a complete, ready-to-flash sketch (Wi-Fi + RS485 Modbus read +
  HTTP(S) POST). Confirm the RS485 register map/baud against your sensor datasheet before use.
- `send_npk_example.ino` is the smaller HTTP helper only, if you prefer to keep your own RS485
  reading code and just call `sendSensorData(...)` with real values.

Never invent values for testing in production code.

## local LAN testing

1. Run `npm run dev:api` on your computer.
2. Find your computer's LAN IP (for example `192.168.1.50`).
3. Set `API_URL_VALUE` to `http://192.168.1.50:3001/api/sensor-data`.
4. Make sure the ESP32 and computer are on the same Wi-Fi network and that your firewall allows
   port 3001.
5. `localhost` will not work from the ESP32 unless the firmware runs on the same machine.

## Production HTTPS

- Deploy the API to Vercel and use the public `https://.../api/sensor-data` URL.
- Use `WiFiClientSecure` with a real root CA certificate (`setCACert`), as shown in the example.
- Do not use `client.setInsecure()` as a permanent solution.
- Only treat a 2xx response as a successful transmission.

## MQ-137 later

The current firmware reads only the 7-in-1 RS485 sensor. When the MQ-137 is installed:

1. Connect its analog output to an ESP32 ADC input through a voltage divider.
2. Calibrate the sensor and convert to ppm using your calibration curve.
3. Pass the calibrated ppm as the optional eighth argument to `sendSensorData(...)`.
4. Leave it as `nullptr` until then; NPK transmissions must continue to work.

Raw ADC voltage must never be reported as ammonia concentration.

## Hardware scope

Monitoring only: no heater, mixing motor, relay, exhaust-fan control, automatic certification,
or compost quality decisions.
