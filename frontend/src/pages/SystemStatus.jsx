import { Activity, Cpu, Database, Leaf, Radio, Server, Wind } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { PageHeader } from '../components/ui/page-header';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/ui/status-badge';
import { useSystemHealth } from '../hooks/useLiveReadings';
import { formatTimestamp, relativeTime } from '../utils/format';

function StatusCard({ icon: Icon, title, detail, status, ammonia = false, lastSeen }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-card bg-forest/8 text-forest">
            <Icon size={18} strokeWidth={1.8} />
          </div>
          <div>
            <p className="text-sm font-medium text-charcoal">{title}</p>
            <p className="text-[11px] text-muted">{detail}</p>
          </div>
        </div>
        <StatusBadge status={status} ammonia={ammonia} />
      </div>
      <div className="mt-4 border-t border-line pt-3 text-[11px] text-muted">
        {lastSeen ? `Last confirmed: ${relativeTime(lastSeen)}` : 'No confirmation received yet'}
      </div>
    </Card>
  );
}

export default function SystemStatus() {
  const { device } = useOutletContext();
  const health = useSystemHealth(10000);

  const info = device.data;
  const healthData = health.data;
  const healthFailed = Boolean(health.error) || healthData?.success === false;

  const espStatus = info?.esp32?.status || 'unknown';
  const npkStatus = info?.npk?.status || 'unknown';
  const ammoniaStatus = info?.ammonia?.status || 'offline';
  // Reaching this endpoint at all proves the backend is running, even if MongoDB is down.
  const backendStatus = health.error ? 'disconnected' : 'connected';
  const mongoStatus =
    healthFailed ? 'disconnected' : healthData?.mongodb === 'connected' ? 'connected' : 'disconnected';
  const apiStatus = health.error
    ? 'unavailable'
    : healthData?.api === 'available'
      ? 'available'
      : 'unavailable';

  const refreshAll = () => {
    device.refresh();
    health.refresh();
  };

  return (
    <>
      <PageHeader
        title="System Status"
        description="Each subsystem is reported independently from live backend data."
        actions={
          <Button onClick={refreshAll}>
            <Activity size={15} />
            Refresh status
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatusCard
          icon={Radio}
          title="ESP32"
          detail="NodeMCU ESP32-S · ESP32-001"
          status={espStatus}
          lastSeen={info?.esp32?.lastSeen}
        />
        <StatusCard
          icon={Leaf}
          title="NPK Sensor"
          detail="7-in-1 RS485 soil sensor"
          status={npkStatus}
          lastSeen={info?.npk?.lastReadingAt}
        />
        <StatusCard
          icon={Wind}
          title="MQ-137"
          detail="Ammonia sensor (not installed)"
          status={ammoniaStatus}
          ammonia
          lastSeen={info?.ammonia?.lastReadingAt}
        />
        <StatusCard icon={Server} title="Backend" detail="Vercel serverless API" status={backendStatus} />
        <StatusCard
          icon={Database}
          title="MongoDB"
          detail="Atlas persistent storage"
          status={mongoStatus}
        />
        <StatusCard icon={Cpu} title="API" detail="/api health check" status={apiStatus} />
      </div>

      {(device.error || health.error) && (
        <div className="mt-4 rounded-card border border-danger/25 bg-danger/5 px-4 py-3 text-xs text-danger">
          {device.error || health.error}
        </div>
      )}

      <Card className="mt-4 p-5">
        <p className="h2-label">Last health check</p>
        <p className="mt-1 text-sm font-medium text-charcoal">
          {healthData?.timestamp ? formatTimestamp(healthData.timestamp, { withSeconds: true }) : '--'}
        </p>
        <p className="mt-3 max-w-2xl text-xs text-muted">
          An offline MQ-137 is expected in this prototype and does not make the ESP32, NPK sensor,
          backend, MongoDB or API unavailable.
        </p>
      </Card>
    </>
  );
}
