import { RefreshCw } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { PageHeader } from '../components/ui/page-header';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/ui/status-badge';
import { SensorGrid } from '../components/sensors/SensorGrid';
import { useLiveReadings } from '../hooks/useLiveReadings';
import { useSettings } from '../hooks/useSettings';
import { AMMONIA_SENSOR, NPK_SENSORS, PROJECT } from '../utils/sensors';
import { formatTimestamp, relativeTime } from '../utils/format';
import { readingStatus } from '../utils/status';

function SummaryItem({ label, children }) {
  return (
    <div className="px-5 py-4">
      <p className="h2-label">{label}</p>
      <div className="mt-1.5 text-sm font-medium text-charcoal">{children}</div>
    </div>
  );
}

export default function Overview() {
  const { device } = useOutletContext();
  const { refreshInterval, compactCards } = useSettings();
  const live = useLiveReadings(refreshInterval);

  const npkReading = live.npk.data?.data || null;
  const npkTimestamp = live.npk.data?.lastUpdated || null;
  const npkThreshold = device.data?.npk?.onlineThresholdMs || 120000;
  const npkStatus = live.npk.error
    ? 'error'
    : npkReading
      ? readingStatus(npkTimestamp, npkThreshold)
      : 'waiting_for_data';

  const ammoniaTimestamp = live.ammonia.data?.lastReadingAt || null;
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
      timestamp: ammoniaTimestamp,
      status: ammoniaStatus,
    },
  ];

  const espStatus = device.data?.esp32?.status || 'offline';
  const lastSeen = device.data?.esp32?.lastSeen || null;

  return (
    <>
      <PageHeader
        title="Overview"
        description="Current curing-bin conditions from the ESP32. Values are shown only when real readings exist."
        actions={
          <Button onClick={live.refreshAll} disabled={live.loading}>
            <RefreshCw size={15} className={live.loading ? 'animate-spin' : ''} />
            Refresh
          </Button>
        }
      />

      {live.error && (
        <div className="mb-5 rounded-card border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger">
          Some readings could not be loaded: {live.error}
        </div>
      )}

      <Card className="mb-6 grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        <SummaryItem label="Project">{PROJECT.name}</SummaryItem>
        <SummaryItem label="Device ID">{PROJECT.deviceId}</SummaryItem>
        <SummaryItem label="ESP32 connection">
          <StatusBadge status={espStatus} />
        </SummaryItem>
        <SummaryItem label="Last successful transmission">
          <span title={formatTimestamp(lastSeen, { withSeconds: true })}>
            {relativeTime(lastSeen)}
          </span>
          <span className="ml-2 text-xs font-normal text-muted">
            {lastSeen ? formatTimestamp(lastSeen) : ''}
          </span>
        </SummaryItem>
      </Card>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-charcoal">Sensor readings</h2>
        <span className="text-xs text-muted">
          Auto-refresh every {refreshInterval / 1000}s
        </span>
      </div>

      <SensorGrid cards={cards} loading={live.loading} compact={compactCards} />

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <p className="h2-label">NPK sensor</p>
          <div className="mt-2 flex items-center gap-2">
            <StatusBadge status={npkStatus} />
            <span className="text-xs text-muted">7-in-1 RS485 soil sensor</span>
          </div>
          <p className="mt-3 text-xs text-muted">
            Availability is based on the timestamp of the last accepted transmission.
          </p>
        </Card>
        <Card className="p-5">
          <p className="h2-label">MQ-137 ammonia sensor</p>
          <div className="mt-2 flex items-center gap-2">
            <StatusBadge status={ammoniaStatus} ammonia />
            <span className="text-xs text-muted">Not installed yet</span>
          </div>
          <p className="mt-3 text-xs text-muted">
            Ammonia connectivity is tracked independently from the ESP32.
          </p>
        </Card>
        <Card className="p-5">
          <p className="h2-label">Data source</p>
          <p className="mt-2 text-sm font-medium text-charcoal">MongoDB Atlas</p>
          <p className="mt-3 text-xs text-muted">
            No sample or fabricated readings are substituted for missing data.
          </p>
        </Card>
      </div>
    </>
  );
}
