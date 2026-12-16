import { Info, Wind } from 'lucide-react';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { StatusBadge } from '../components/ui/status-badge';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { MetricChart } from '../components/charts/MetricChart';
import { api } from '../services/api';
import { usePolling } from '../hooks/usePolling';
import { useSettings } from '../hooks/useSettings';
import { formatTimestamp, formatValue, relativeTime } from '../utils/format';

export default function AmmoniaMonitoring() {
  const { refreshInterval } = useSettings();
  const ammoniaLive = usePolling((signal) => api.getAmmoniaLatest(signal), {
    intervalMs: Math.max(refreshInterval, 10000),
  });
  const history = usePolling(
    (signal) => api.getAmmoniaHistory({ page: 1, pageSize: 200 }, signal),
    { intervalMs: 15000 }
  );

  const reading = ammoniaLive.data?.reading ?? null;
  const status = ammoniaLive.error ? 'error' : ammoniaLive.data?.status || 'offline';
  const lastReadingAt = ammoniaLive.data?.lastReadingAt || null;
  const records = history.data?.data || [];
  const chartData = [...records].reverse();

  return (
    <>
      <PageHeader
        title="Ammonia Monitoring"
        description="Dedicated MQ-137 interface. This sensor is not installed yet, so it remains Offline until a calibrated reading arrives."
        actions={
          <Button onClick={() => { ammoniaLive.refresh(); history.refresh(); }}>
            Refresh sensor
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-card bg-sage/15 text-forest">
                <Wind size={20} strokeWidth={1.8} />
              </div>
              <div>
                <p className="text-sm font-semibold text-charcoal">MQ-137 Ammonia Sensor</p>
                <p className="text-xs text-muted">Ammonia concentration · ppm</p>
              </div>
            </div>
            <StatusBadge status={status} ammonia />
          </div>

          <div className="mt-8 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tracking-tight text-charcoal tabular-nums">
              {formatValue(reading, 1)}
            </span>
            <span className="text-sm font-medium text-muted">ppm</span>
          </div>
          <p className="mt-2 text-sm text-muted">
            {status === 'online' ? 'Receiving calibrated ammonia readings.' : 'Waiting for sensor data.'}
          </p>

          <div className="mt-6 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div>
              <p className="h2-label">Last successful ammonia reading</p>
              <p className="mt-1 text-sm font-medium text-charcoal">
                {lastReadingAt ? formatTimestamp(lastReadingAt, { withSeconds: true }) : '--'}
              </p>
            </div>
            <div>
              <p className="h2-label">Time since last reading</p>
              <p className="mt-1 text-sm font-medium text-charcoal">
                {lastReadingAt ? relativeTime(lastReadingAt) : 'Never'}
              </p>
            </div>
          </div>

          {ammoniaLive.error && (
            <div className="mt-4 rounded-card border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">
              {ammoniaLive.error}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <p className="h2-label">Sensor availability</p>
          <div className="mt-3 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="text-muted">Hardware status</span>
              <StatusBadge status={status} ammonia />
            </div>
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="text-muted">Installed</span>
              <span className="font-medium text-charcoal">No</span>
            </div>
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="text-muted">Interface</span>
              <span className="font-medium text-charcoal">ESP32 ADC</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Availability window</span>
              <span className="font-medium text-charcoal">30 seconds</span>
            </div>
          </div>
          <div className="mt-5 flex items-start gap-2 rounded-card border border-line bg-offwhite px-3 py-3 text-xs text-muted">
            <Info size={15} className="mt-0.5 shrink-0 text-sage" />
            <span>
              MQ-137 status is independent of the ESP32. An online ESP32 does not make the
              ammonia sensor online.
            </span>
          </div>
        </Card>
      </div>

      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Historical ammonia chart</h2>
            <p className="mt-0.5 text-xs text-muted">Rendered only from stored MQ-137 readings.</p>
          </div>
          <span className="text-xs text-muted">{records.length} records</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Ammonia concentration</CardTitle>
            <span className="text-xs text-muted">ppm</span>
          </CardHeader>
          <CardContent className="pb-3">
            {chartData.length ? (
              <MetricChart
                showCard={false}
                data={chartData}
                metric={{
                  key: 'ammonia',
                  label: 'Ammonia',
                  unit: 'ppm',
                  color: '#829B82',
                  decimals: 1,
                }}
              />
            ) : (
              <EmptyState
                icon={Wind}
                title="MQ-137 Offline"
                description="No ammonia data is currently available. -- ppm is shown because the sensor has not reported a valid reading. The chart will appear after calibration and integration."
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <p className="h2-label">Planned integration</p>
        <ul className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2">
          <li>• MQ-137 analog output connected to an ESP32 ADC input.</li>
          <li>• Voltage divider protection for the analog signal.</li>
          <li>• Calibration before reporting ppm values.</li>
          <li>• Calibrated ppm sent as the optional `ammonia` JSON field.</li>
          <li>• Raw ADC voltage is never reported as ammonia concentration.</li>
          <li>• Existing NPK transmissions continue without the ammonia field.</li>
        </ul>
      </Card>
    </>
  );
}
