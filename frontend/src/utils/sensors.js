import {
  Activity,
  Cpu,
  Droplets,
  FlaskConical,
  History,
  LayoutDashboard,
  Leaf,
  Radio,
  Settings,
  Sprout,
  Thermometer,
  Wheat,
  Wind,
  Zap,
} from 'lucide-react';

/** Display metadata only - values always come from the API. */
export const NPK_SENSORS = [
  {
    key: 'moisture',
    label: 'Soil Moisture',
    shortLabel: 'Moisture',
    unit: '%',
    icon: Droplets,
    decimals: 1,
    color: '#315C45',
    description: 'Volumetric water content',
  },
  {
    key: 'temperature',
    label: 'Temperature',
    shortLabel: 'Temp',
    unit: '°C',
    icon: Thermometer,
    decimals: 1,
    color: '#829B82',
    description: 'Curing bin temperature',
  },
  {
    key: 'ec',
    label: 'Electrical Conductivity',
    shortLabel: 'EC',
    unit: 'µS/cm',
    icon: Zap,
    decimals: 0,
    color: '#315C45',
    description: 'Soluble salt concentration',
  },
  {
    key: 'ph',
    label: 'pH',
    shortLabel: 'pH',
    unit: 'pH',
    icon: FlaskConical,
    decimals: 1,
    color: '#829B82',
    description: 'Soil acidity / alkalinity',
  },
  {
    key: 'nitrogen',
    label: 'Nitrogen',
    shortLabel: 'N',
    unit: 'mg/kg',
    icon: Sprout,
    decimals: 0,
    color: '#315C45',
    description: 'Available nitrogen',
  },
  {
    key: 'phosphorus',
    label: 'Phosphorus',
    shortLabel: 'P',
    unit: 'mg/kg',
    icon: Leaf,
    decimals: 0,
    color: '#829B82',
    description: 'Available phosphorus',
  },
  {
    key: 'potassium',
    label: 'Potassium',
    shortLabel: 'K',
    unit: 'mg/kg',
    icon: Wheat,
    decimals: 0,
    color: '#315C45',
    description: 'Available potassium',
  },
];

export const AMMONIA_SENSOR = {
  key: 'ammonia',
  label: 'MQ-137 Ammonia',
  shortLabel: 'NH₃',
  unit: 'ppm',
  icon: Wind,
  decimals: 1,
  color: '#829B82',
  description: 'Waiting for MQ-137 sensor connection',
};

export const ALL_SENSORS = [...NPK_SENSORS, AMMONIA_SENSOR];

export const CHART_METRICS = [
  { key: 'temperature', label: 'Temperature', unit: '°C', color: '#829B82', decimals: 1 },
  { key: 'moisture', label: 'Moisture', unit: '%', color: '#315C45', decimals: 1 },
  { key: 'ph', label: 'pH', unit: 'pH', color: '#737A74', decimals: 1 },
  { key: 'ec', label: 'Electrical Conductivity', unit: 'µS/cm', color: '#315C45', decimals: 0 },
  { key: 'nitrogen', label: 'Nitrogen', unit: 'mg/kg', color: '#315C45', decimals: 0 },
  { key: 'phosphorus', label: 'Phosphorus', unit: 'mg/kg', color: '#829B82', decimals: 0 },
  { key: 'potassium', label: 'Potassium', unit: 'mg/kg', color: '#315C45', decimals: 0 },
];

export const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/live', label: 'Live Monitoring', icon: Radio },
  { to: '/history', label: 'Sensor History', icon: History },
  { to: '/ammonia', label: 'Ammonia Monitoring', icon: Wind },
  { to: '/device', label: 'Device Management', icon: Cpu },
  { to: '/system', label: 'System Status', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const PROJECT = {
  name: 'Hairc2Harvest',
  deviceId: 'ESP32-001',
  subtitle: 'Smart Curing Bin',
};
