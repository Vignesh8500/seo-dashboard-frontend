import { useEffect, useMemo, useState } from 'react';
import { geoEquirectangular, geoPath, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { num } from './utils/format';

const GEO_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
const WIDTH = 800;
const HEIGHT = 400;

const ALIASES = {
  'united states': 'united states of america',
  'russia': 'russian federation',
  'south korea': 'korea, republic of',
  'czechia': 'czech republic',
  'ivory coast': "côte d'ivoire",
  'laos': "lao people's democratic republic",
  'vietnam': 'viet nam',
  'syria': 'syrian arab republic',
  'iran': 'iran, islamic republic of',
  'tanzania': 'united republic of tanzania',
  'moldova': 'republic of moldova',
  'bolivia': 'bolivia (plurinational state of)',
  'venezuela': 'venezuela (bolivarian republic of)',
};

export default function WorldMap({ countries = [] }) {
  const [geo, setGeo] = useState(null);
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(GEO_URL)
      .then(res => res.json())
      .then(topo => {
        if (!cancelled) setGeo(feature(topo, topo.objects.countries));
      })
      .catch(err => {
        if (!cancelled) setError(err.message);
      });
    return () => { cancelled = true; };
  }, []);

  const totalSessions = useMemo(
    () => countries.reduce((s, c) => s + (c.sessions || 0), 0) || 1,
    [countries]
  );

  const { pathGen, landPaths, bubbles, unmatched } = useMemo(() => {
    if (!geo) return { pathGen: null, landPaths: [], bubbles: [], unmatched: [] };
    const projection = geoEquirectangular().fitSize([WIDTH, HEIGHT], geo);
    const pGen = geoPath(projection);

    const sessionsByName = {};
    countries.forEach(c => {
      sessionsByName[c.country.trim().toLowerCase()] = c.sessions;
    });

    const getSessions = featureName => {
      const key = (featureName || '').trim().toLowerCase();
      if (sessionsByName[key] !== undefined) return sessionsByName[key];
      for (const [ga4Name, mapName] of Object.entries(ALIASES)) {
        if (mapName === key && sessionsByName[ga4Name] !== undefined) {
          return sessionsByName[ga4Name];
        }
      }
      return 0;
    };

    const maxSessions = Math.max(...countries.map(c => c.sessions), 1);
    const computedBubbles = geo.features
      .map(f => {
        const sessions = getSessions(f.properties.name);
        if (!sessions) return null;
        const centroid = geoCentroid(f);
        const [x, y] = projection(centroid);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        const radius = 4 + Math.sqrt(sessions / maxSessions) * 20;
        return { name: f.properties.name, sessions, x, y, radius };
      })
      .filter(Boolean);

    const matchedGA4Names = new Set(
      computedBubbles.map(b => {
        const entry = Object.entries(sessionsByName).find(([, v]) => v === b.sessions);
        return entry ? entry[0] : null;
      })
    );
    const missing = countries.filter(c => {
      const key = c.country.trim().toLowerCase();
      return key !== '(not set)' && key !== '' && !matchedGA4Names.has(key);
    });

    return {
      pathGen: pGen,
      landPaths: geo.features.map((f, i) => ({ key: i, d: pGen(f) })),
      bubbles: computedBubbles,
      unmatched: missing,
    };
  }, [geo, countries]);

  if (error) return <p className="muted-sm">Could not load map data ({error}).</p>;
  if (!geo || !pathGen) return <p className="muted-sm">Loading geographic map…</p>;

  return (
    <div className="worldmap-wrap">
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 8 }}>
        <button type="button" className="btn btn-secondary btn-xs" onClick={() => setZoom(z => Math.min(2.5, +(z + 0.35).toFixed(2)))} title="Zoom in">
          <ZoomIn size={13} />
        </button>
        <button type="button" className="btn btn-secondary btn-xs" onClick={() => setZoom(z => Math.max(1, +(z - 0.35).toFixed(2)))} title="Zoom out">
          <ZoomOut size={13} />
        </button>
        {zoom > 1 && (
          <button type="button" className="btn btn-secondary btn-xs" onClick={() => setZoom(1)} title="Reset zoom">
            <RotateCcw size={13} />
          </button>
        )}
      </div>

      <div style={{ overflow: 'hidden', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.2s var(--ease)',
          }}
        >
          <g>
            {landPaths.map(p => (
              <path key={p.key} d={p.d} className="worldmap-land" />
            ))}
          </g>
          {bubbles.map((b, i) => (
            <circle
              key={i}
              cx={b.x}
              cy={b.y}
              r={b.radius / Math.sqrt(zoom)}
              className="worldmap-bubble"
              onMouseEnter={() => setHover(b)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
      </div>

      {hover && (
        <div className="worldmap-tooltip" style={{ top: 44, left: 12 }}>
          <strong>{hover.name}</strong> · <span className="tabular">{num(hover.sessions)} sessions</span>{' '}
          <span className="muted-sm">({((hover.sessions / totalSessions) * 100).toFixed(1)}%)</span>
        </div>
      )}

      {unmatched.length > 0 && (
        <p className="form-hint" style={{ marginTop: 8 }}>
          Not plotted on map: {unmatched.map(c => c.country).join(', ')}
        </p>
      )}
    </div>
  );
}
