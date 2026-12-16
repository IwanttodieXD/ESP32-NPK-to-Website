import { useMemo, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { StatusBadge } from '../components/ui/status-badge';
import { MetricChart } from '../components/charts/MetricChart';
import { api } from '../services/api';
import { usePolling } from '../hooks/usePolling';
import { CHART_METRICS } from '../utils/sensors';
import {
  exportCsv,
  formatTimestamp,
  formatValue,
  fromDateTimeLocal,
  rangeToDates,
  toDateTimeLocal,
} from '../utils/format';

const RANGES = [
  { value: '1h', label: '1 hour' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'all', label: 'All' },
  { value: 'custom', label: 'Custom range' },
];

const TABLE_COLUMNS = [
  { key: 'timestamp', label: 'Timestamp', decimals: 0 },
  ...CHART_METRICS.map((metric) => ({ key: metric.key, label: metric.label, decimals: metric.decimals })),
];

export default function SensorHistory() {
  const [range, setRange] = useState('24h');
  const [startDate, setStartDate] = useState(() => rangeToDates('24h').startDate);
  const [endDate, setEndDate] = useState(() => rangeToDates('24h').endDate);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const npkHistory = usePolling(
    (signal) =>
      api.getSensorHistory({ startDate, endDate, page, pageSize, limit: pageSize }, signal),
    { intervalMs: 15000, key: `${startDate}|${endDate}|${page}|${pageSize}` }
  );

  const ammoniaHistory = usePolling(
    (signal) => api.getAmmoniaHistory({ startDate, endDate, page: 1, pageSize: 500 }, signal),
    { intervalMs: 15000, key: `ammonia|${startDate}|${endDate}` }
  );

  const records = npkHistory.data?.data || [];
  const pagination = npkHistory.data?.pagination || {
    page: 1,
    pageSize,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
  };
  const chartData = useMemo(() => [...records].reverse(), [records]);
  const ammoniaRecords = ammoniaHistory.data?.data || [];
  const ammoniaChartData = useMemo(() => [...ammoniaRecords].reverse(), [ammoniaRecords]);

  function changeRange(value) {
    setRange(value);
    const dates = rangeToDates(value);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
    setPage(1);
  }

  function clearFilters() {
    setRange('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  }

  function handleExport() {
    exportCsv(
      records,
      TABLE_COLUMNS.map((column) => ({
        label: column.label,
        value: (row) =>
          column.key === 'timestamp' ? formatTimestamp(row.timestamp) : row[column.key],
      })),
      `hairc2harvest-npk-page-${page}.csv`
    );
  }

  return (
    <>
      <PageHeader
        title="Sensor History"
        description="Stored NPK and ammonia readings from MongoDB Atlas. No sample data is generated."
        actions={
          <Button onClick={handleExport} disabled={!records.length}>
            <Download size={15} />
            Export CSV
          </Button>
        }
      />

      <Card className="mb-6 p-4">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <label className="h2-label mb-1 block" htmlFor="range">
              Time range
            </label>
            <select
              id="range"
              className="h2-input"
              value={range}
              onChange={(event) => changeRange(event.target.value)}
            >
              {RANGES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="h2-label mb-1 block" htmlFor="start">
              Start date
            </label>
            <input
              id="start"
              type="datetime-local"
              className="h2-input"
              value={toDateTimeLocal(startDate)}
              onChange={(event) => {
                setStartDate(fromDateTimeLocal(event.target.value));
                setRange('custom');
                setPage(1);
              }}
            />
          </div>
          <div>
            <label className="h2-label mb-1 block" htmlFor="end">
              End date
            </label>
            <input
              id="end"
              type="datetime-local"
              className="h2-input"
              value={toDateTimeLocal(endDate)}
              onChange={(event) => {
                setEndDate(fromDateTimeLocal(event.target.value));
                setRange('custom');
                setPage(1);
              }}
            />
          </div>
          <div>
            <label className="h2-label mb-1 block" htmlFor="pageSize">
              Rows per page
            </label>
            <select
              id="pageSize"
              className="h2-input"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {[25, 50, 100, 200].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={clearFilters} className="w-full">
              <RotateCcw size={15} />
              Reset filters
            </Button>
          </div>
        </div>
      </Card>

      {npkHistory.error && (
        <div className="mb-4 rounded-card border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger">
          {npkHistory.error}
        </div>
      )}

      <Card className="mb-6 overflow-hidden">
        <CardHeader>
          <CardTitle>NPK readings</CardTitle>
          <span className="text-xs text-muted">{pagination.total} records in range</span>
        </CardHeader>
        {records.length ? (
          <>
            <div className="h2-scroll overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-xs">
                <thead className="border-b border-line bg-offwhite text-muted">
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column.key} className="whitespace-nowrap px-4 py-3 font-medium">
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {records.map((record) => (
                    <tr key={record._id} className="hover:bg-offwhite/60">
                      {TABLE_COLUMNS.map((column) => (
                        <td
                          key={column.key}
                          className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal"
                        >
                          {column.key === 'timestamp'
                            ? formatTimestamp(record.timestamp, { withSeconds: true })
                            : formatValue(record[column.key], column.decimals)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs text-muted">
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={!pagination.hasPrev}
                >
                  Previous
                </Button>
                <Button
                  onClick={() => setPage((value) => value + 1)}
                  disabled={!pagination.hasNext}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title="No NPK readings in this range"
            description="Change the date range or wait for the ESP32 to send validated sensor data."
          />
        )}
      </Card>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-charcoal">NPK history charts</h2>
        <span className="text-xs text-muted">Newest readings first in the table above</span>
      </div>
      {records.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {CHART_METRICS.map((metric) => (
            <MetricChart key={metric.key} metric={metric} data={chartData} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="Charts unavailable" description="No stored readings to plot yet." />
        </Card>
      )}

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Ammonia history (MQ-137)</h2>
            <p className="mt-0.5 text-xs text-muted">Shown only when real MQ-137 records exist.</p>
          </div>
          <StatusBadge
            status={ammoniaHistory.data?.status || 'offline'}
            ammonia
          />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Ammonia concentration</CardTitle>
            <span className="text-xs text-muted">ppm</span>
          </CardHeader>
          <CardContent className="pb-3">
            {ammoniaChartData.length ? (
              <MetricChart
                showCard={false}
                data={ammoniaChartData}
                metric={{
                  key: 'ammonia',
                  label: 'Ammonia',
                  unit: 'ppm',
                  color: '#829B82',
                  decimals: 1,
                }}
              />
            ) : (
              <EmptyState
                title="No ammonia data available"
                description="The MQ-137 is not installed yet. This chart stays hidden until a valid ammonia reading is received."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
