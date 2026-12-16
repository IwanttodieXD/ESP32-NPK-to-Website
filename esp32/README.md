# ESP32 connection (NodeMCU ESP32-S)

## Selected hardware and wiring

- **Controller:** NodeMCU ESP32-S; UART2 RX GPIO16, TX GPIO17 (8N1).
- **Soil sensor:** 7-in-1 RS485 sensor powered from the regulated 5V supply
  (sensor rating 5–30V). The 4800 baud, slave ID 1, and seven-register map in
  the sketch are seller examples and must be confirmed for the exact sensor.
- **RS485 converter:** automatic-direction MAX3485 powered from 3.3V. Connect
  converter TXD to ESP32 GPIO17, RXD to GPIO16, D+/A to sensor A, and D-/B to
  sensor B. Tie grounds together; no DE/RE GPIO is used. Swap A/B if the sensor
  does not respond.
- **MQ-137:** not installed. GPIO34 is reserved for its analog output, but the
  firmware leaves ammonia acquisition disabled and sends no ammonia until a
  real, calibrated ppm value is available. If AO can exceed 3.3V, use a
  divider (10k from AO to GPIO34, 15k from GPIO34 to GND) and verify the actual
  module output before connecting it. Never connect a 5V analog output
  directly to an ESP32 pin.
- Use a common ground. Confirm the MQ-137 module's current draw before relying
  on the 5V/3A supply, and do not connect USB and external 5V simultaneously
  unless the board supports safe dual powering.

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

- `hairc2harvest_esp32.ino` is the firmware sketch (Wi-Fi + RS485 Modbus read +
  HTTP(S) POST). Confirm the RS485 register map/count, scaling, and baud against
  the exact sensor documentation before relying on its readings.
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

The current firmware reads only the 7-in-1 RS485 sensor. The MQ-137 is not
installed, so ammonia remains unavailable/offline and is not included in
uploads. When it is installed:

1. Connect its analog output to GPIO34 through a voltage divider that keeps
   the ESP32 input within its safe range (the documented 10k/15k divider puts
   10k between AO and GPIO34, and 15k between GPIO34 and GND).
2. Calibrate the sensor and convert to ppm using your calibration curve.
3. Pass the calibrated ppm as the optional eighth argument to `sendSensorData(...)`.
4. Leave it as `nullptr` until then; NPK transmissions must continue to work.

Raw ADC voltage must never be reported as ammonia concentration.

## Hardware scope

Monitoring only: no heater, mixing motor, relay, exhaust-fan control, automatic certification,
or compost quality decisions.
