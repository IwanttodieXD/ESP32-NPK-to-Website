import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { PageHeader } from '../components/ui/page-header';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/ui/status-badge';
import { SensorGrid } from '../components/sensors/SensorGrid';
import { LiveTrendChart } from '../components/charts/LiveTrendChart';
import { api } from '../services/api';
import { usePolling } from '../hooks/usePolling';
import { useLiveReadings } from '../hooks/useLiveReadings';
import { useSettings } from '../hooks/useSettings';
import { AMMONIA_SENSOR, NPK_SENSORS } from '../utils/sensors';
import { formatTimestamp } from '../utils/format';
import { isStale, readingStatus } from '../utils/status';

export default function LiveMonitoring() {
  const { device } = useOutletContext();
  const { refreshInterval, compactCards } = useSettings();
  const live = useLiveReadings(refreshInterval);
  const history = usePolling((signal) => api.getSensorHistory({ page: 1, pageSize: 20 }, signal), {
    intervalMs: 15000,
  });

  const npkReading = live.npk.data?.data || null;
  const npkTimestamp = live.npk.data?.lastUpdated || null;
  const threshold = device.data?.npk?.onlineThresholdMs || 120000;
  const npkStatus = live.npk.error
    ? 'error'
    : npkReading
      ? readingStatus(npkTimestamp, threshold)
      : 'waiting_for_data';

  const ammoniaStatus = live.ammonia.error ? 'error' : live.ammonia.data?.status || 'offline';

  const cards = [
    ...NPK_SENSORS.map((sensor) => ({
      ...sensor,
      value: npkReading ? npkReading[sensor.key] : null,
      timestamp: npkTimestamp,
      status: npkStatus,
    })),
    {
      ...AMMONIA_SENSOR,
      value: live.ammonia.data?.reading ?? null,
      timestamp: live.ammonia.data?.lastReadingAt || null,
      status: ammoniaStatus,
    },
  ];

  const stale = isStale(npkTimestamp, threshold);
  const chartData = [...(history.data?.data || [])].reverse();

  return (
    <>
      <PageHeader
        title="Live Monitoring"
        description="Readings refresh automatically from the backend without reloading the page."
        actions={
          <Button onClick={() => { live.refreshAll(); history.refresh(); }} disabled={live.loading}>
            <RefreshCw size={15} className={live.loading ? 'animate-spin' : ''} />
            Refresh now
          </Button>
        }
      />

      {live.npk.error && (
        <div className="mb-4 rounded-card border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger">
          <span className="font-medium">Error:</span> {live.npk.error}
        </div>
      )}

      {!live.npk.error && stale && (
        <div className="mb-4 flex items-start gap-2 rounded-card border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            Data is stale. The last accepted NPK transmission was over {threshold / 60000} minutes
            ago. Check the ESP32 connection.
          </span>
        </div>
      )}

      {!live.npk.error && !npkReading && !live.loading && (
        <div className="mb-4 flex items-start gap-2 rounded-card border border-line bg-white px-4 py-3 text-sm text-muted">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-sage" />
          <span>Waiting for the first validated transmission from ESP32-001.</span>
        </div>
      )}

      <Card className="mb-5 flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="flex items-center gap-2">
            <span className="h2-label">NPK</span>
            <StatusBadge status={npkStatus} />
          </span>
          <span className="flex items-center gap-2">
            <span className="h2-label">MQ-137</span>
            <StatusBadge status={ammoniaStatus} ammonia />
          </span>
          <span className="flex items-center gap-2">
            <span className="h2-label">ESP32</span>
            <StatusBadge status={device.data?.esp32?.status || 'offline'} />
          </span>
        </div>
        <div className="text-xs text-muted">
          <span>Last successful update: </span>
          <span className="font-medium text-charcoal">
            {npkTimestamp ? formatTimestamp(npkTimestamp, { withSeconds: true }) : '--'}
          </span>
          <span className="ml-2">· every {refreshInterval / 1000}s</span>
        </div>
      </Card>

      <SensorGrid cards={cards} loading={live.loading} compact={compactCards} />

      <div className="mt-6">
        <LiveTrendChart readings={chartData} />
      </div>
    </>
  );
}
