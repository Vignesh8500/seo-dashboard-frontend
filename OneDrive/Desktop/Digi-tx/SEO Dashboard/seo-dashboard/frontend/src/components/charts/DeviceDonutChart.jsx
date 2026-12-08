import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import DeviceIcon from '../../DeviceIcon';
import { num } from '../../utils/format';

const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-5)', 'var(--chart-4)'];

export default function DeviceDonutChart({ devices = [] }) {
  const total = devices.reduce((s, d) => s + (d.sessions || 0), 0);

  if (!devices.length || !total) {
    return <p className="muted-sm">No device data available yet.</p>;
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
      <div style={{ width: 170, height: 170, position: 'relative', flexShrink: 0, margin: '0 auto' }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={devices}
              dataKey="sessions"
              nameKey="device"
              innerRadius={52}
              outerRadius={74}
              paddingAngle={3}
              stroke="none"
            >
              {devices.map((d, idx) => (
                <Cell key={d.device} fill={COLORS[idx % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
                fontSize: 12,
              }}
              formatter={val => [`${num(val)} (${((val / total) * 100).toFixed(1)}%)`, 'Sessions']}
            />
          </PieChart>
        </ResponsiveContainer>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <span className="tabular" style={{ fontSize: 17, fontWeight: 600 }}>{num(total)}</span>
          <span className="muted-sm" style={{ fontSize: 11 }}>sessions</span>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {devices.map((d, idx) => {
          const share = ((d.sessions / total) * 100).toFixed(1);
          return (
            <div
              key={d.device}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '6px 8px',
                borderRadius: 8,
                background: 'var(--surface-2)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: COLORS[idx % COLORS.length] }} />
                <DeviceIcon device={d.device} size={15} />
                <span style={{ textTransform: 'capitalize', fontWeight: 500, fontSize: 13 }}>{d.device}</span>
              </div>
              <div className="tabular" style={{ fontSize: 12.5 }}>
                <strong>{share}%</strong>{' '}
                <span className="muted-sm">({num(d.sessions)})</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
