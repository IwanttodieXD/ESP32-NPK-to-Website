import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatTimeOnly, formatValue } from '../../utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/empty-state';

export function MetricChart({ data = [], metric, height = 220, showCard = true }) {
  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
        <CartesianGrid stroke="#E4E8E3" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="timestamp"
          tickFormatter={formatTimeOnly}
          tick={{ fill: '#737A74', fontSize: 11 }}
          axisLine={{ stroke: '#E4E8E3' }}
          tickLine={false}
          minTickGap={32}
        />
        <YAxis
          tick={{ fill: '#737A74', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={54}
          domain={['auto', 'auto']}
        />
        <Tooltip
          labelFormatter={(value) => formatTimeOnly(value)}
          formatter={(value) => [`${formatValue(value, metric.decimals)} ${metric.unit}`, metric.label]}
          contentStyle={{
            border: '1px solid #E4E8E3',
            borderRadius: '6px',
            fontSize: '12px',
            boxShadow: '0 1px 2px rgba(37,42,39,0.05)',
          }}
        />
        <Line
          type="monotone"
          dataKey={metric.key}
          stroke={metric.color}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3, fill: metric.color }}
          isAnimationActive={false}
          connectNulls={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );

  const body = data.length ? (
    chart
  ) : (
    <EmptyState
      title="No readings yet"
      description="A chart will appear once real sensor data is received from the ESP32."
      className="py-10"
    />
  );

  if (!showCard) return body;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{metric.label}</CardTitle>
        <span className="text-xs text-muted">{metric.unit}</span>
      </CardHeader>
      <CardContent className="pb-3">{body}</CardContent>
    </Card>
  );
}
