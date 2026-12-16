import { Cpu, RefreshCw } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/ui/status-badge';
import { formatTimestamp, relativeTime } from '../utils/format';
import { API_BASE_URL } from '../services/api';

function DetailRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-right text-sm font-medium text-charcoal">{value}</span>
    </div>
  );
}

export default function DeviceManagement() {
  const { device } = useOutletContext();
  const info = device.data;
  const esp = info?.esp32;
  const npk = info?.npk;
  const ammonia = info?.ammonia;

  return (
    <>
      <PageHeader
        title="Device Management"
        description="Registered ESP32 device and independent sensor availability. API secrets are never displayed."
        actions={
          <Button onClick={device.refresh} disabled={device.loading}>
            <RefreshCw size={15} className={device.loading ? 'animate-spin' : ''} />
            Refresh
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-card bg-forest/8 text-forest">
              <Cpu size={21} strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <p className="text-base font-semibold text-charcoal">
                {info?.deviceName || 'Hairc2Harvest Curing Bin'}
              </p>
              <p className="mt-0.5 text-xs text-muted">{info?.deviceId || 'ESP32-001'}</p>
              <div className="mt-3">
                <StatusBadge status={esp?.status || 'offline'} />
              </div>
            </div>
          </div>

          <div className="mt-6">
            <DetailRow label="Device type" value={info?.deviceType || 'NodeMCU ESP32-S'} />
            <DetailRow
              label="Last communication"
              value={esp?.lastSeen ? formatTimestamp(esp.lastSeen, { withSeconds: true }) : '--'}
            />
            <DetailRow label="Time since last communication" value={relativeTime(esp?.lastSeen)} />
            <DetailRow
              label="Registration"
              value={info?.registered ? 'Registered in database' : 'Awaiting first transmission'}
            />
          </div>

          {device.error && (
            <div className="mt-4 rounded-card border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">
              {device.error}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <p className="h2-label">Sensor availability</p>
          <div className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-charcoal">7-in-1 RS485 soil sensor</span>
                <StatusBadge status={npk?.status || 'waiting_for_data'} />
              </div>
              <p className="mt-1 text-xs text-muted">
                Last reading: {npk?.lastReadingAt ? relativeTime(npk.lastReadingAt) : 'Never'}
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-charcoal">MQ-137 ammonia sensor</span>
                <StatusBadge status={ammonia?.status || 'offline'} ammonia />
              </div>
              <p className="mt-1 text-xs text-muted">
                Last reading: {ammonia?.lastReadingAt ? relativeTime(ammonia.lastReadingAt) : 'Never'}
              </p>
            </div>
          </div>
          <p className="mt-5 text-xs text-muted">
            Sensor availability is derived from real reading timestamps, not from ESP32 Wi-Fi state.
          </p>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>API communication</CardTitle>
          <StatusBadge status={info?.api?.status || 'unavailable'} />
        </CardHeader>
        <CardContent>
          <DetailRow label="Protocol" value={info?.communication?.protocol || 'HTTPS'} />
          <DetailRow label="Ingestion endpoint" value={info?.communication?.endpoint || '/api/sensor-data'} />
          <DetailRow
            label="Authentication header"
            value={info?.communication?.authHeader || 'x-api-key'}
          />
          <DetailRow
            label="Server key configured"
            value={info?.communication?.keyConfigured ? 'Yes (value hidden)' : 'No'}
          />
          <DetailRow label="Frontend API base URL" value={API_BASE_URL} />
          <p className="mt-4 text-xs text-muted">
            The API key is stored only in server environment variables and in the ESP32
            <code className="mx-1 rounded bg-offwhite px-1 py-0.5">secrets.h</code>
            file. It is never returned to this dashboard.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
