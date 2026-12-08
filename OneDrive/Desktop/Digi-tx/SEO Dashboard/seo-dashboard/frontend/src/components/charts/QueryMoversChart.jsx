import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { num } from '../../utils/format';

export default function QueryMoversChart({ winners = [], losers = [] }) {
  const data = [
    ...winners.slice(0, 5).map(i => ({
      query: i.key.length > 26 ? `${i.key.slice(0, 24)}…` : i.key,
      fullQuery: i.key,
      delta: i.clicks - i.prevClicks,
      clicks: i.clicks,
      prevClicks: i.prevClicks,
    })),
    ...losers.slice(0, 5).map(i => ({
      query: i.key.length > 26 ? `${i.key.slice(0, 24)}…` : i.key,
      fullQuery: i.key,
      delta: i.clicks - i.prevClicks,
      clicks: i.clicks,
      prevClicks: i.prevClicks,
    })),
  ].sort((a, b) => b.delta - a.delta);

  if (data.length === 0) {
    return <p className="muted-sm">No queries crossed the click-change thresholds in this period.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={Math.max(190, data.length * 28)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" stroke="var(--text-dim)" fontSize={11} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="query"
          width={150}
          stroke="var(--text-secondary)"
          fontSize={11.5}
          tickLine={false}
          axisLine={false}
        />
        <ReferenceLine x={0} stroke="var(--border-strong)" />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            fontSize: 12,
          }}
          formatter={(val, _name, item) => [
            `${val > 0 ? '+' : ''}${num(val)} clicks (${num(item.payload.prevClicks)} → ${num(item.payload.clicks)})`,
            item.payload.fullQuery,
          ]}
        />
        <Bar dataKey="delta" radius={[4, 4, 4, 4]} barSize={14}>
          {data.map((entry, idx) => (
            <Cell key={idx} fill={entry.delta >= 0 ? 'var(--success)' : 'var(--error)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
