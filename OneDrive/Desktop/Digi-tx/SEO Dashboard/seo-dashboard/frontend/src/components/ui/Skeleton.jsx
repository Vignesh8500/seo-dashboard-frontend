export function Skeleton({ width = '100%', height = 14, radius = 6, style }) {
  return <div className="skeleton" style={{ width, height, borderRadius: radius, ...style }} />;
}

export function KpiSkeletonGrid({ count = 4 }) {
  return (
    <div className="kpi-grid-modern">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="panel kpi-card">
          <Skeleton width="48%" height={11} />
          <Skeleton width="62%" height={26} style={{ marginTop: 10 }} />
          <Skeleton width="38%" height={12} style={{ marginTop: 10 }} />
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ height = 220 }) {
  return (
    <div className="panel" style={{ padding: 20 }}>
      <Skeleton width="32%" height={12} style={{ marginBottom: 14 }} />
      <Skeleton width="100%" height={height} radius={8} />
    </div>
  );
}
