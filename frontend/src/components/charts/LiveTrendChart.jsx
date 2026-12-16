import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatTimeOnly } from '../../utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/empty-state';

export function LiveTrendChart({ readings = [] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent trend</CardTitle>
        <span className="text-xs text-muted">Last {readings.length} stored readings</span>
      </CardHeader>
      <CardContent className="pb-3">
        {readings.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={readings} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="#E4E8E3" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatTimeOnly}
                tick={{ fill: '#737A74', fontSize: 11 }}
                axisLine={{ stroke: '#E4E8E3' }}
                tickLine={false}
                minTickGap={40}
              />
              <YAxis yAxisId="temp" tick={{ fill: '#737A74', fontSize: 11 }} width={44} />
              <YAxis
                yAxisId="moist"
                orientation="right"
                tick={{ fill: '#737A74', fontSize: 11 }}
                width={44}
              />
              <Tooltip
                labelFormatter={(value) => formatTimeOnly(value)}
                contentStyle={{
                  border: '1px solid #E4E8E3',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="temperature"
                name="Temperature (°C)"
                stroke="#829B82"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="moist"
                type="monotone"
                dataKey="moisture"
                name="Moisture (%)"
                stroke="#315C45"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <EmptyState
            title="No trend available"
            description="The chart will populate from stored ESP32 readings."
            className="py-10"
          />
        )}
      </CardContent>
    </Card>
  );
}
