import { useCallback } from 'react';
import { api } from '../services/api';
import { usePolling } from './usePolling';

/** NPK and MQ-137 are polled independently: one being offline cannot affect the other. */
export function useLiveReadings(intervalMs = 4000) {
  const npk = usePolling((signal) => api.getSensorLatest(signal), { intervalMs });
  const ammonia = usePolling((signal) => api.getAmmoniaLatest(signal), {
    intervalMs: Math.max(intervalMs, 10000),
  });

  const refreshAll = useCallback(() => {
    npk.refresh();
    ammonia.refresh();
  }, [npk.refresh, ammonia.refresh]);

  return {
    npk,
    ammonia,
    refreshAll,
    loading: !npk.data && npk.loading,
    error: npk.error || ammonia.error,
    lastUpdated: npk.data?.lastUpdated || null,
  };
}

export function useDeviceStatus(intervalMs = 10000) {
  return usePolling((signal) => api.getDeviceStatus(signal), { intervalMs });
}

export function useSystemHealth(intervalMs = 10000) {
  return usePolling((signal) => api.getHealth(signal), { intervalMs });
}
