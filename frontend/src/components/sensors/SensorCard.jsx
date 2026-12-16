import { cn } from '../../utils/cn';
import { formatTimestamp, formatValue } from '../../utils/format';
import { Card } from '../ui/card';
import { StatusBadge } from '../ui/status-badge';

export function SensorCard({ sensor, compact = false }) {
  const Icon = sensor.icon;
  const value = formatValue(sensor.value, sensor.decimals);
  const isAmmonia = sensor.key === 'ammonia';

  return (
    <Card className={cn('flex flex-col justify-between', compact ? 'p-3.5' : 'p-4')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-card bg-forest/8 text-forest">
            <Icon size={16} strokeWidth={1.9} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-charcoal">{sensor.label}</p>
            {!compact && <p className="truncate text-[11px] text-muted">{sensor.description}</p>}
          </div>
        </div>
        <StatusBadge status={sensor.status} ammonia={isAmmonia} showDot />
      </div>

      <div className="mt-5 flex items-baseline gap-1.5">
        <span className="text-[28px] font-semibold leading-none tracking-tight text-charcoal tabular-nums">
          {value}
        </span>
        <span className="text-xs font-medium text-muted">{sensor.unit}</span>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-muted">
        <span>Last updated</span>
        <span className="truncate text-right">{formatTimestamp(sensor.timestamp)}</span>
      </div>
    </Card>
  );
}
