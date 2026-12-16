import { Info, Settings as SettingsIcon } from 'lucide-react';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { useSettings } from '../hooks/useSettings';
import { CONFIG } from '../services/api';
import { cn } from '../utils/cn';

export default function Settings() {
  const { refreshInterval, setRefreshInterval, compactCards, setCompactCards } = useSettings();

  return (
    <>
      <PageHeader
        title="Settings"
        description="Dashboard preferences and connection information. Secrets are not shown here."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dashboard preferences</CardTitle>
            <SettingsIcon size={16} className="text-muted" />
          </CardHeader>
          <CardContent>
            <label className="h2-label mb-1 block" htmlFor="refresh">
              Live refresh interval
            </label>
            <select
              id="refresh"
              className="h2-input"
              value={refreshInterval}
              onChange={(event) => setRefreshInterval(Number(event.target.value))}
            >
              <option value={3000}>3 seconds</option>
              <option value={4000}>4 seconds (default)</option>
              <option value={5000}>5 seconds</option>
              <option value={10000}>10 seconds</option>
            </select>
            <p className="mt-2 text-xs text-muted">Saved in this browser. Used by live pages.</p>

            <div className="mt-6 border-t border-line pt-5">
              <p className="h2-label mb-2">Sensor card density</p>
              <div className="flex gap-2">
                {[
                  { value: false, label: 'Comfortable' },
                  { value: true, label: 'Compact' },
                ].map((option) => (
                  <button
                    key={String(option.value)}
                    type="button"
                    onClick={() => setCompactCards(option.value)}
                    className={cn(
                      'flex-1 rounded-card border px-3 py-2 text-sm',
                      compactCards === option.value
                        ? 'border-forest bg-forest/5 font-medium text-forest'
                        : 'border-line text-muted hover:bg-offwhite'
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Connection information</CardTitle>
            <Info size={16} className="text-muted" />
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-line text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs text-muted">Project</dt>
                <dd className="font-medium text-charcoal">{CONFIG.projectName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs text-muted">Device ID</dt>
                <dd className="font-medium text-charcoal">{CONFIG.deviceId}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs text-muted">API base URL</dt>
                <dd className="break-all text-right font-medium text-charcoal">
                  {CONFIG.apiBaseUrl}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs text-muted">Authentication</dt>
                <dd className="font-medium text-charcoal">Server-side x-api-key</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted">
              The device API key and MongoDB credentials exist only as server environment
              variables. They are never bundled into frontend JavaScript.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <p className="h2-label">About this prototype</p>
        <ul className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2">
          <li>• Monitoring and data transmission only.</li>
          <li>• No heaters, motors, relays or exhaust fan controls.</li>
          <li>• No automatic compost quality decisions.</li>
          <li>• Seven NPK readings are required for each transmission.</li>
          <li>• Ammonia is optional; the MQ-137 is not installed yet.</li>
          <li>• Missing readings display as --, never as zero.</li>
        </ul>
      </Card>
    </>
  );
}
