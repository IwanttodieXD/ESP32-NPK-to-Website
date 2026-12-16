import { Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { NAV_ITEMS, PROJECT } from '../../utils/sensors';
import { StatusBadge } from '../ui/status-badge';
import { relativeTime } from '../../utils/format';

export function Topbar({ onMenu, device }) {
  const { pathname } = useLocation();
  const current = NAV_ITEMS.find((item) => item.to === pathname);
  const espStatus = device.data?.esp32?.status || 'offline';
  const lastSeen = device.data?.esp32?.lastSeen;

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-line bg-white/95 px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          className="rounded-card p-1.5 text-muted hover:bg-offwhite hover:text-charcoal lg:hidden"
        >
          <Menu size={20} />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-charcoal">
            {current?.label || PROJECT.name}
          </p>
          <p className="hidden truncate text-xs text-muted sm:block">
            {PROJECT.name} · {PROJECT.deviceId}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-[11px] text-muted">Last transmission</p>
          <p className="text-xs font-medium text-charcoal">{relativeTime(lastSeen)}</p>
        </div>
        <StatusBadge status={espStatus} />
      </div>
    </header>
  );
}
