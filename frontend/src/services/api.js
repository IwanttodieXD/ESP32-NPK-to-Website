/**
 * Single, centralised API client for the whole frontend.
 * All backend responses are real; there is no mock/fallback sensor data here.
 */

const RAW_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
export const API_BASE_URL = RAW_BASE.replace(/\/$/, '');

export const CONFIG = {
  apiBaseUrl: API_BASE_URL,
  deviceId: 'ESP32-001',
  projectName: 'Hairc2Harvest',
};

async function request(path, options = {}) {
  const {
    method = 'GET',
    params = {},
    body,
    signal,
    timeoutMs = 10000,
    allowErrorResponse = false,
  } = options;

  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) search.set(key, String(value));
  });

  const query = search.toString();
  const url = `${API_BASE_URL}${path}${query ? `?${query}` : ''}`;

  const controller = new AbortController();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    let payload;
    try {
      payload = await response.json();
    } catch (_error) {
      throw new Error(`API returned a non-JSON response (HTTP ${response.status}).`);
    }

    if (!response.ok || payload.success === false) {
      if (allowErrorResponse) return payload;
      throw new Error(payload.message || `Request failed with HTTP ${response.status}.`);
    }

    return payload;
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (error instanceof TypeError) {
      throw new Error('Cannot reach the API. Check that the backend server is running.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getSensorLatest: (signal) => request('/sensor-data/latest', { signal }),
  getSensorHistory: (params, signal) => request('/sensor-data/history', { params, signal }),
  getAmmoniaLatest: (signal) => request('/ammonia/latest', { signal }),
  getAmmoniaHistory: (params, signal) => request('/ammonia/history', { params, signal }),
  getDeviceStatus: async (signal) =>
    (await request('/device/status', { signal })).data,
  getHealth: (signal) => request('/health', { signal, allowErrorResponse: true }),
};
