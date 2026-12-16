import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import { SettingsProvider } from './hooks/useSettings';
import Overview from './pages/Overview';
import LiveMonitoring from './pages/LiveMonitoring';
import SensorHistory from './pages/SensorHistory';
import AmmoniaMonitoring from './pages/AmmoniaMonitoring';
import DeviceManagement from './pages/DeviceManagement';
import SystemStatus from './pages/SystemStatus';
import Settings from './pages/Settings';

export default function App() {
  return (
    <BrowserRouter>
      <SettingsProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<Overview />} />
            <Route path="/live" element={<LiveMonitoring />} />
            <Route path="/history" element={<SensorHistory />} />
            <Route path="/ammonia" element={<AmmoniaMonitoring />} />
            <Route path="/device" element={<DeviceManagement />} />
            <Route path="/system" element={<SystemStatus />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Route>
        </Routes>
      </SettingsProvider>
    </BrowserRouter>
  );
}
