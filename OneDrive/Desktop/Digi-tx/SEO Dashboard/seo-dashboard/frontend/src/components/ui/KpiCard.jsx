import { ArrowUp, ArrowDown, Minus } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import Tooltip from './Tooltip';

export default function KpiCard({
  label,
  value,
  previousLabel,
  deltaText,
  dir = 'flat',
  tone = 'flat',
  tooltip,
  sparkline,
  accentColor = 'var(--accent)',
}) {
  const Arrow = dir === 'up' ? ArrowUp : dir === 'down' ? ArrowDown : Minus;

  return (
    <div className="panel kpi-card">
      <div className="kpi-head">
        <div className="kpi-label-row">
          <span className="eyebrow">{label}</span>
          {tooltip && <Tooltip text={tooltip} />}
        </div>
        {deltaText != null && (
          <span className={`delta-pill delta-${tone}`}>
            <Arrow size={11} />
            <span>{deltaText}</span>
          </span>
        )}
      </div>

      <div className="kpi-body">
        <div className="kpi-numbers">
          <div className="kpi-num tabular">{value}</div>
          {previousLabel && <div className="kpi-sub tabular">{previousLabel}</div>}
        </div>

        {Array.isArray(sparkline) && sparkline.length > 1 && (
          <div className="kpi-sparkline" aria-hidden="true">
            <ResponsiveContainer width="100%" height={36}>
              <AreaChart data={sparkline} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={accentColor}
                  strokeWidth={1.6}
                  fill={accentColor}
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
