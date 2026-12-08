import { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { parseGA4Date, formatDateLabel, num } from '../../utils/format';

const SERIES = [
  { key: 'sessions', label: 'Sessions', color: 'var(--chart-1)' },
  { key: 'users', label: 'Active Users', color: 'var(--chart-2)' },
  { key: 'conversions', label: 'Key Events', color: 'var(--chart-3)' },
];

export default function TrafficTrendChart({ traffic = [], height = 270 }) {
  const [visible, setVisible] = useState({ sessions: true, users: true, conversions: false });

  const chartData = useMemo(
    () =>
      [...traffic]
        .map(row => ({ ...row, parsedDate: parseGA4Date(row.date) }))
        .sort((a, b) => a.parsedDate - b.parsedDate)
        .map(row => ({ ...row, label: formatDateLabel(row.parsedDate) })),
    [traffic]
  );

  const toggle = key => {
    setVisible(prev => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  return (
    <div>
      <div className="controls-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="controls-row" style={{ gap: 6 }}>
          {SERIES.map(s => (
            <button
              key={s.key}
              type="button"
              className={`btn btn-xs ${visible[s.key] ? 'btn-secondary' : ''}`}
              style={{
                opacity: visible[s.key] ? 1 : 0.55,
                background: visible[s.key] ? 'var(--surface-2)' : 'transparent',
                color: 'var(--text)',
                borderColor: visible[s.key] ? 'var(--border-strong)' : 'var(--border)',
              }}
              onClick={() => toggle(s.key)}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} />
              {s.label}
            </button>
          ))}
        </div>
        <span className="muted-sm">Last 28 days · GA4</span>
      </div>

      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={chartData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {SERIES.map(s => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity={0.22} />
                <stop offset="95%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" stroke="var(--text-dim)" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="var(--text-dim)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => num(v)} />
          <Tooltip
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              borderRadius: 8,
              fontSize: 12,
              boxShadow: 'var(--shadow-md)',
            }}
            formatter={(val, name) => [num(val), SERIES.find(s => s.key === name)?.label || name]}
          />
          {SERIES.filter(s => visible[s.key]).map(s => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              fill={`url(#grad-${s.key})`}
              dot={false}
              activeDot={{ r: 4 }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
