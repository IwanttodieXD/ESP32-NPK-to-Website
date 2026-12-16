# Hairc2Harvest

**IoT Smart Curing Bin · monitoring prototype**

Hairc2Harvest monitors compost curing conditions after it leaves a rotary composter. A NodeMCU
ESP32-S reads a 7-in-1 RS485 soil sensor, sends readings over Wi-Fi to a Vercel Serverless API,
stores them in MongoDB Atlas, and displays real values in a React dashboard.

> **Current scope:** sensor monitoring, data transmission, storage and display only.
> There are **no** heaters, mixers, relays, exhaust fan controls, automatic certification, or
> compost quality decisions. The MQ-137 ammonia sensor is **not installed yet** and stays Offline
> until a calibrated reading arrives. Missing readings always display `--`, never `0`.

---

## 1. Technologies used

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 6, JavaScript, Tailwind CSS 3, React Router 7 |
| UI | Local 21st.dev-style copy-paste primitives (`src/components/ui`), Lucide icons |
| Charts | Recharts |
| Backend | Node.js, Express-compatible Vercel Serverless Functions, Mongoose |
| Database | MongoDB Atlas |
| Deployment | Vercel (frontend + API) |
| Testing | `node:test`, `mongodb-memory-server` for integration tests |

---

## 2. Folder structure

```text
hairc2harvest/
├── api/                              # Vercel Serverless Functions (file-based routing)
│   ├── sensor-data/
│   │   ├── index.js                  # POST /api/sensor-data
│   │   ├── latest.js                 # GET  /api/sensor-data/latest
│   │   └── history.js                # GET  /api/sensor-data/history
│   ├── ammonia/
│   │   ├── latest.js                 # GET  /api/ammonia/latest
│   │   └── history.js                # GET  /api/ammonia/history
│   ├── device/
│   │   └── status.js                 # GET  /api/device/status
│   └── health.js                     # GET  /api/health
├── backend/
│   ├── config/database.js            # Reused Mongoose connection
│   ├── models/
│   │   ├── SensorReading.js          # Seven NPK values + server timestamp
│   │   ├── AmmoniaReading.js         # Real MQ-137 values only
│   │   └── Device.js                 # Device connectivity (separate from sensors)
│   ├── controllers/                  # Request logic reused by Vercel + local server
│   ├── middleware/auth.js            # x-api-key validation
│   └── utils/                        # Validation, status, HTTP helpers
├── server/local.js                   # Local Express API using the SAME handlers
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── charts/               # Recharts wrappers
│   │   │   ├── sensors/              # Sensor cards and grids
│   │   │   ├── ui/                   # Buttons, cards, badges, skeletons
│   │   │   └── layout/               # Sidebar, Topbar
│   │   ├── contexts/                 # Reserved for shared React contexts
│   │   ├── hooks/                    # Polling, settings, live readings
│   │   ├── layouts/AppLayout.jsx
│   │   ├── pages/                    # Seven navigation pages
│   │   ├── services/api.js           # Single API base URL / client
│   │   ├── utils/                    # Formatting, statuses, sensor metadata
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── esp32/
│   ├── README.md                     # ESP32 wiring / firmware integration notes
│   ├── secrets.example.h             # Same macro names as your existing secrets.h
│   └── send_npk_example.ino          # HTTP upload helper only
├── tests/
│   ├── unit/                         # Validation + status logic
│   └── integration/                  # Full API data path with in-memory MongoDB
├── .env.example
├── .gitignore
├── package.json
├── vercel.json                       # Build, output, SPA rewrites
└── README.md
```

`api/**` files are discovered automatically by Vercel's file-based routing. `vercel.json` only
configures the Vite build, the `frontend/dist` output directory, and SPA rewrites so refreshing a
dashboard page never returns 404. API paths are excluded from the SPA rewrite.

---

## 3. Prerequisites

- Node.js 20 or newer (Vercel default Node 22 works)
- npm
- MongoDB Atlas account (free M0 cluster is fine)
- Vercel account
- Arduino IDE / PlatformIO for ESP32 firmware
- Existing ESP32 firmware with `secrets.h` using `API_URL_VALUE` and `DEVICE_API_KEY_VALUE`

---

## 4. Installation

```bash
cd hairc2harvest
npm install
cd frontend && npm install && cd ..
```

Generate a device API key:

```bash
openssl rand -hex 32
```

Copy the environment templates:

```bash
cp .env.example .env
cp frontend/.env.example frontend/.env
```

Fill in `.env` (server only):

```dotenv
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.mongodb.net/hairc2harvest?retryWrites=true&w=majority
DEVICE_API_KEY=paste_the_generated_key_here
DEVICE_ID=ESP32-001
DEVICE_NAME=Hairc2Harvest Curing Bin
DEVICE_TYPE=NodeMCU ESP32-S
PORT=3001
CORS_ORIGIN=*
DEVICE_ONLINE_THRESHOLD_MS=60000
NPK_ONLINE_THRESHOLD_MS=120000
AMMONIA_ONLINE_THRESHOLD_MS=30000
```

Fill in `frontend/.env` (non-secret):

```dotenv
VITE_API_BASE_URL=http://localhost:3001/api
```

> Never put `DEVICE_API_KEY` or the database URI in a `VITE_` variable. Vite bundles those into
> browser JavaScript.

---

## 5. MongoDB Atlas setup

1. Create a cluster and a database user (database access).
2. In **Network Access**, allow Vercel's serverless egress. For a prototype, `0.0.0.0/0` is often
   used; restrict it to known Vercel IPs for production.
3. Copy the connection string and replace `<password>` with the database user password.
4. Set it as `MONGODB_URI` locally and in Vercel.
5. Mongoose creates the collections and indexes on first use:
   - `sensorreadings`: index `{ deviceId: 1, timestamp: -1 }`
   - `ammoniareadings`: index `{ deviceId: 1, timestamp: -1 }`
   - `devices`: unique `deviceId`

No seed data is provided. The dashboard intentionally starts empty.

---

## 6. Local development

Run API and frontend together:

```bash
npm run dev:all
```

Or in two terminals:

```bash
npm run dev:api        # http://localhost:3001/api
npm run dev:frontend   # http://localhost:5173
```

Vite proxies `/api` to the local API, so `VITE_API_BASE_URL` may also be left as `/api`.

Verify the backend:

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/sensor-data/latest
curl http://localhost:3001/api/ammonia/latest
```

Build and test:

```bash
npm run build
npm test
npm run test:integration   # downloads an in-memory MongoDB binary on first run
npm run test:all
```

---

## 7. REST API

All responses are JSON. GET endpoints are public read-only; only the ESP32 POST requires the
device API key.

### POST `/api/sensor-data`

Headers: `Content-Type: application/json`, `x-api-key: <DEVICE_API_KEY>`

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

`ammonia` is optional. It is stored separately only when a finite number is supplied. Omitting it
never creates a zero/null ammonia record and never changes MQ-137 status.

Success `201`:

```json
{
  "success": true,
  "message": "Sensor data received successfully",
  "data": { "deviceId": "ESP32-001", "timestamp": "2026-01-01T12:00:00.000Z", "ammoniaStored": false, "duplicate": false }
}
```

Errors: `400` invalid JSON / missing or non-numeric NPK fields, `401` missing or wrong API key,
`403` unknown device ID, `405` wrong method, `500` database not configured.

### GET `/api/sensor-data/latest`

```json
{
  "success": true,
  "data": { "deviceId": "ESP32-001", "temperature": 28.5, "timestamp": "..." },
  "hasData": true,
  "status": "online",
  "lastUpdated": "..."
}
```

When no reading exists, `data` and `lastUpdated` are `null`, `hasData` is `false`, and status is
`waiting_for_data`.

### GET `/api/sensor-data/history`

Query: `startDate`, `endDate` (ISO dates), `page` (default 1), `pageSize` (default 50, max 500),
optional `deviceId`.

```json
{
  "success": true,
  "data": [ /* newest first */ ],
  "pagination": { "page": 1, "pageSize": 50, "total": 12, "totalPages": 1, "hasNext": false, "hasPrev": false }
}
```

### GET `/api/ammonia/latest`

Before any real reading:

```json
{
  "success": true,
  "data": null,
  "reading": null,
  "lastReadingAt": null,
  "status": "offline",
  "available": false,
  "sensor": "MQ-137"
}
```

MQ-137 becomes `online` only for 30 seconds after a valid ammonia reading. An online ESP32 never
makes the MQ-137 online.

### GET `/api/ammonia/history`

Same filtering/pagination as NPK history. Returns an empty `data: []` until real records exist.

### GET `/api/device/status`

Returns device name/id/type, `esp32` (status + lastSeen), `npk` (status + lastReadingAt),
`ammonia` (status + lastReadingAt + installed), `api`, `communication` (endpoint, protocol,
auth header name, `keyConfigured` boolean only — never the key value), and thresholds.

### GET `/api/health`

Returns `backend`, `mongodb`, `api`, `status`, `timestamp`, `environment`, `uptimeSeconds`.
Returns HTTP 200 when MongoDB is connected and HTTP 503 when it is not.

---

## 8. Postman testing

1. Create a collection `Hairc2Harvest`.
2. Set collection variable `baseUrl` = `http://localhost:3001/api` locally or
   `https://<project>.vercel.app/api` in production.
3. Set collection variable `deviceKey` to your device key (Postman only; never in frontend code).
4. `POST {{baseUrl}}/sensor-data` → Header `x-api-key: {{deviceKey}}`, body raw JSON using the
   payload above. Expect `201`.
5. Repeat without `ammonia`, then with `"ammonia": 12.5`.
6. `GET {{baseUrl}}/sensor-data/latest`, `GET .../sensor-data/history?page=1&pageSize=10`.
7. `GET {{baseUrl}}/ammonia/latest`, `GET .../ammonia/history`.
8. `GET {{baseUrl}}/device/status`, `GET {{baseUrl}}/health`.
9. Negative tests: remove `potassium`, send `"temperature": "hot"`, send invalid JSON, remove the
   API key. Expect `400`/`401`.

---

## 9. ESP32 connection

See `esp32/README.md`. Summary:

- Keep the existing `secrets.h` macro names `API_URL_VALUE` and `DEVICE_API_KEY_VALUE`.
- Update `API_URL_VALUE` from the old `/api/temperature` endpoint to
  `https://<your-project>.vercel.app/api/sensor-data`.
- Send `x-api-key` on every POST; treat only 2xx as success.
- Production uses HTTPS with real certificate validation (`setCACert`), not `setInsecure()`.
- For local LAN testing use `http://<computer-LAN-IP>:3001/api/sensor-data` (HTTP is acceptable on
  a trusted local network only).
- Hardware: NodeMCU ESP32-S + 7-in-1 RS485 soil sensor + MAX3485 TTL-to-RS485 converter.
- Current firmware reads seven NPK values; it does not read ammonia yet.

---

## 10. Vercel deployment

1. Push this repository to GitHub/GitLab/Bitbucket and import it into Vercel.
2. Vercel settings are already described in `vercel.json`:
   - **Build command:** `npm --prefix frontend run build`
   - **Output directory:** `frontend/dist`
   - **Install command:** `npm install && npm --prefix frontend install`
3. Add environment variables in Vercel:
   - `MONGODB_URI` — Atlas connection string
   - `DEVICE_API_KEY` — same key as `DEVICE_API_KEY_VALUE` in ESP32 `secrets.h`
   - `DEVICE_ID`, `DEVICE_NAME`, `DEVICE_TYPE` (optional overrides)
   - `CORS_ORIGIN` (optional, defaults to `*`)
   - `DEVICE_ONLINE_THRESHOLD_MS`, `NPK_ONLINE_THRESHOLD_MS`, `AMMONIA_ONLINE_THRESHOLD_MS`
   - `VITE_API_BASE_URL` — `https://<your-project>.vercel.app/api` (or `/api` for same-origin)
4. Deploy. Vercel creates functions from `api/**` automatically; no long-running Express server is
   used in production.
5. `server/local.js` is **only** for local development.
6. The SPA rewrite in `vercel.json` makes direct navigation and refresh of `/overview`, `/live`,
   etc. resolve to `index.html`, while `/api/*` stays routed to the functions.

---

## 11. Dashboard pages

| Page | Purpose |
| --- | --- |
| Overview | Project header, ESP32 status, last transmission, eight sensor cards |
| Live Monitoring | Auto-refresh (3–10 s), manual refresh, stale/error/waiting states, recent trend |
| Sensor History | Date filters, presets, pagination, CSV export, seven NPK charts, ammonia chart |
| Ammonia Monitoring | MQ-137 status, `-- ppm` when offline, separate history, no fabricated data |
| Device Management | Registered device, last communication, sensor availability, API details (no key) |
| System Status | Independent ESP32 / NPK / MQ-137 / backend / MongoDB / API status |
| Settings | Refresh interval, card density, connection info, prototype scope |

The sidebar collapses on desktop and becomes a drawer on mobile. Active navigation is highlighted.

---

## 12. Availability logic

| State | Meaning |
| --- | --- |
| Online | A real, validated reading/transmission arrived within the configured window |
| Stale data | A real reading exists but is older than the window |
| Offline | No transmission yet, or older than the device window; MQ-137 always Offline without a recent ammonia reading |
| Waiting for data | No NPK record exists yet |
| Error | Backend request failed |

Windows: ESP32 60 s, NPK 120 s, MQ-137 30 s (override via environment variables). Statuses are
derived from database timestamps only. The frontend polls with a single in-flight request per
hook and aborts pending requests on unmount.

---

## 13. Troubleshooting

| Problem | Check |
| --- | --- |
| Dashboard shows `--` everywhere | No successful transmissions yet. POST test data from Postman/ESP32. No mock data is provided by design. |
| `401 Unauthorized` | `x-api-key` header missing or different from `DEVICE_API_KEY` / `DEVICE_API_KEY_VALUE`. |
| `403 Unknown deviceId` | Payload device ID differs from `DEVICE_ID` (default `ESP32-001`). |
| `400 temperature must be a finite number` | Send JSON numbers, not quoted strings; include all seven NPK fields. |
| `500 MONGODB_URI is not configured` | Set the server variable (not in frontend), then restart the local API / redeploy. |
| `/api/health` returns 503 | Atlas is unreachable: check URI, password, database user and Network Access. |
| Vercel dashboard refresh 404 | Confirm `vercel.json` rewrites and that `frontend/dist` is the output directory. |
| ESP32 cannot reach local API | Use the computer's LAN IP, not `localhost`; open port 3001 in the firewall. |
| ESP32 HTTPS fails | Install the correct root CA and call `setCACert`; do not rely on `setInsecure()`. |
| MQ-137 shows Offline | Expected: the sensor is not installed. It turns Online only after a calibrated reading. |
| Ammonia chart hidden | No ammonia records exist; the chart is deliberately hidden, not filled with fake data. |

---

## 14. Future MQ-137 integration

1. Wire MQ-137 analog output to an ESP32 ADC input through a voltage divider.
2. Calibrate the sensor (known ppm points) and derive a conversion function.
3. In firmware, set the optional `ammonia` field to the **calibrated ppm** value only.
4. Redeploy; `/api/ammonia/latest` will report `online` for 30 s after each valid reading and the
   ammonia chart will appear automatically.
5. Never send raw ADC values as ppm, and never let ammonia affect NPK or ESP32 status.

---

## 15. Design notes

- Forest green `#315C45`, sage `#829B82`, off-white `#F7F8F5`, white cards, charcoal text.
- No gradients, glow, glassmorphism, neon colors or heavy animation.
- Subtle borders, minimal shadows, 6px corners, readable typography, responsive layouts.
- 21st.dev components are used in their intended copy-paste style: small local primitives in
  `frontend/src/components/ui`, not a decorative component library.

---

## 16. Quick reference commands

```bash
# Install
npm install
cd frontend && npm install && cd ..

# Local development
npm run dev:all

# Build / check
npm run build
npm test
npm run test:integration

# Production is deployed by Vercel from Git (no manual server command).
```
