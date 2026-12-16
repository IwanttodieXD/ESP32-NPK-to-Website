import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { Topbar } from '../components/layout/Topbar';
import { useDeviceStatus } from '../hooks/useLiveReadings';
import { cn } from '../utils/cn';

function readCollapsed() {
  try {
    return localStorage.getItem('hairc2harvest.sidebarCollapsed') === 'true';
  } catch (_error) {
    return false;
  }
}

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const device = useDeviceStatus(10000);

  useEffect(() => {
    localStorage.setItem('hairc2harvest.sidebarCollapsed', String(collapsed));
  }, [collapsed]);

  return (
    <div className="min-h-screen bg-offwhite">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden border-r border-line transition-[width] duration-200 lg:block',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        <Sidebar
          collapsed={collapsed}
          onToggle={() => setCollapsed((value) => !value)}
        />
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-charcoal/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 border-r border-line transition-transform duration-200 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <Sidebar isMobile onClose={() => setMobileOpen(false)} />
      </aside>

      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
        <Topbar onMenu={() => setMobileOpen(true)} device={device} />
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet context={{ device }} />
        </main>
      </div>
    </div>
  );
}
