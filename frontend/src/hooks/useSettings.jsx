import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'hairc2harvest.settings.v1';

function readStoredSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      refreshInterval: [3000, 4000, 5000, 10000].includes(Number(stored.refreshInterval))
        ? Number(stored.refreshInterval)
        : 4000,
      compactCards: Boolean(stored.compactCards),
    };
  } catch (_error) {
    return { refreshInterval: 4000, compactCards: false };
  }
}

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(readStoredSettings);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  const value = useMemo(
    () => ({
      ...settings,
      setRefreshInterval: (refreshInterval) => setSettings((s) => ({ ...s, refreshInterval })),
      setCompactCards: (compactCards) => setSettings((s) => ({ ...s, compactCards })),
    }),
    [settings]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used inside SettingsProvider');
  return context;
}
