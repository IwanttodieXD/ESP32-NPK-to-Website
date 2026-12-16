import { Leaf, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS, PROJECT } from '../../utils/sensors';
import { cn } from '../../utils/cn';

export function Sidebar({ collapsed, onToggle, onClose, isMobile = false }) {
  const compact = collapsed && !isMobile;

  return (
    <div className="flex h-full flex-col border-r border-line bg-white">
      <div
        className={cn(
          'flex h-16 items-center border-b border-line px-4',
          compact ? 'justify-center px-2' : 'justify-between'
        )}
      >
        <div className={cn('flex items-center gap-3', compact && 'gap-0')}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-card bg-forest text-white">
            <Leaf size={19} strokeWidth={2} />
          </div>
          {!compact && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-charcoal">{PROJECT.name}</p>
              <p className="truncate text-[11px] text-muted">{PROJECT.subtitle}</p>
            </div>
          )}
        </div>

        {isMobile ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-card p-1.5 text-muted hover:bg-offwhite hover:text-charcoal"
          >
            <X size={18} />
          </button>
        ) : (
          !compact && (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Collapse sidebar"
              className="rounded-card p-1.5 text-muted hover:bg-offwhite hover:text-charcoal"
            >
              <PanelLeftClose size={18} />
            </button>
          )
        )}
      </div>

      {compact && !isMobile && (
        <button
          type="button"
          onClick={onToggle}
          aria-label="Expand sidebar"
          className="mx-auto mt-3 rounded-card p-1.5 text-muted hover:bg-offwhite hover:text-charcoal"
        >
          <PanelLeftOpen size={18} />
        </button>
      )}

      <nav className="h2-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!compact && <p className="h2-label mb-2 px-3">Monitoring</p>}
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={isMobile ? onClose : undefined}
            title={compact ? label : undefined}
            className={({ isActive }) =>
              cn(
                'relative flex items-center gap-3 rounded-card px-3 py-2.5 text-sm transition-colors',
                compact && 'justify-center px-0',
                isActive
                  ? 'bg-forest/10 font-medium text-forest'
                  : 'text-muted hover:bg-forest/5 hover:text-charcoal'
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-forest" />
                )}
                <Icon size={18} strokeWidth={1.8} className="shrink-0" />
                {!compact && <span className="truncate">{label}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className={cn('border-t border-line px-4 py-4', compact && 'px-2 text-center')}>
        {compact ? (
          <span className="text-[10px] font-medium text-muted">v1.0</span>
        ) : (
          <>
            <p className="text-[11px] font-medium text-charcoal">Prototype v1.0</p>
            <p className="mt-0.5 text-[11px] text-muted">Monitoring only · No device controls</p>
          </>
        )}
      </div>
    </div>
  );
}
