import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { num } from '../../utils/format';

export default function AcquisitionBarChart({ channels = [], height = 240 }) {
  const total = channels.reduce((s, c) => s + (c.sessions || 0), 0) || 1;
  const top = channels.slice(0, 8);

  if (top.length === 0) {
    return <p className="muted-sm">No channel acquisition data recorded yet.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={top} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" stroke="var(--text-dim)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => num(v)} />
        <YAxis
          type="category"
          dataKey="channel"
          width={120}
          stroke="var(--text-secondary)"
          fontSize={11.5}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            fontSize: 12,
          }}
          formatter={val => [`${num(val)} sessions (${((val / total) * 100).toFixed(1)}%)`, 'Traffic']}
        />
        <Bar dataKey="sessions" fill="var(--chart-1)" radius={[0, 5, 5, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
