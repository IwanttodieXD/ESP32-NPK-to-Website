import { cn } from '../../utils/cn';

const tones = {
  success: { dot: 'bg-forest', text: 'text-forest', bg: 'bg-forest/8' },
  muted: { dot: 'bg-sage', text: 'text-muted', bg: 'bg-sage/10' },
  warning: { dot: 'bg-warning', text: 'text-warning', bg: 'bg-warning/10' },
  danger: { dot: 'bg-danger', text: 'text-danger', bg: 'bg-danger/10' },
  info: { dot: 'bg-forest', text: 'text-forest', bg: 'bg-forest/5' },
};

/** Maps API status strings to a consistent visual tone. */
export function toneForStatus(status, { ammonia = false } = {}) {
  if (status === 'online' || status === 'connected' || status === 'operational') return 'success';
  if (status === 'stale' || status === 'degraded') return 'warning';
  if (status === 'error' || status === 'unavailable') return 'danger';
  if (status === 'offline' || status === 'disconnected') return ammonia ? 'muted' : 'danger';
  return 'muted'; // waiting_for_data / unknown
}

export function labelForStatus(status) {
  const labels = {
    online: 'Online',
    offline: 'Offline',
    stale: 'Stale data',
    waiting_for_data: 'Waiting for data',
    connected: 'Connected',
    disconnected: 'Disconnected',
    operational: 'Operational',
    degraded: 'Degraded',
    available: 'Available',
    unavailable: 'Unavailable',
    unknown: 'Unknown',
    error: 'Error',
  };
  return labels[status] || status || 'Unknown';
}

export function StatusDot({ tone = 'muted', className }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', tones[tone].dot, className)}
    />
  );
}

export function StatusBadge({
  status,
  label,
  tone,
  ammonia = false,
  className,
  showDot = true,
}) {
  const resolvedTone = tone || toneForStatus(status, { ammonia });
  const resolvedLabel = label || labelForStatus(status);
  const style = tones[resolvedTone] || tones.muted;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
        style.bg,
        style.text,
        className
      )}
    >
      {showDot && <StatusDot tone={resolvedTone} />}
      {resolvedLabel}
    </span>
  );
}
