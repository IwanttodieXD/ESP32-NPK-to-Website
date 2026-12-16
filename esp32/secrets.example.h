#pragma once

// Copy this file to secrets.h (gitignored) on your machine.
// Keep the EXISTING macro names: API_URL_VALUE and DEVICE_API_KEY_VALUE.
// Do not commit real secrets.

// Local LAN testing:
// #define API_URL_VALUE "http://192.168.1.50:3001/api/sensor-data"
//
// Production (Vercel HTTPS):
#define API_URL_VALUE "https://your-project.vercel.app/api/sensor-data"

// Must match DEVICE_API_KEY in Vercel exactly.
// Generate one with: openssl rand -hex 32
#define DEVICE_API_KEY_VALUE "PASTE_YOUR_DEVICE_API_KEY_HERE"
