import { useState } from 'react';
import { ExternalLink, SlidersHorizontal, RotateCcw, KeyRound, Eye, EyeOff } from 'lucide-react';
import api from '../api';
import { useAuth, useToast } from '../hooks/useAppContexts';
import { num, dec, pct, shortUrl, formatDay, errText, COMPARE_DEFAULTS } from '../utils/format';
import KpiCard from './ui/KpiCard';
import Badge from './ui/Badge';
import Modal from './ui/Modal';
import DataTable from './ui/DataTable';
import Tabs from './ui/Tabs';
import { KpiSkeletonGrid } from './ui/Skeleton';
import QueryMoversChart from './charts/QueryMoversChart';

const PRESETS = [
  ['7', '7D'],
  ['28', '28D'],
  ['90', '90D'],
  ['custom', 'Custom'],
];

const COUNTRY_FILTERS = [
  ['ALL', 'All countries'],
  ['ARE', 'UAE (ARE)'],
  ['USA', 'USA'],
  ['GBR', 'UK (GBR)'],
  ['SAU', 'Saudi Arabia'],
  ['IND', 'India'],
];

const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

function pctMeta(changePct) {
  if (changePct == null) return { dir: 'up', tone: 'good', text: 'new' };
  if (Math.abs(changePct) < 0.05) return { dir: 'flat', tone: 'flat', text: '0.0%' };
  const up = changePct > 0;
  return { dir: up ? 'up' : 'down', tone: up ? 'good' : 'bad', text: `${Math.abs(changePct).toFixed(1)}%` };
}

function posMeta(delta) {
  if (delta == null) return { dir: 'flat', tone: 'flat', text: '—' };
  if (Math.abs(delta) < 0.05) return { dir: 'flat', tone: 'flat', text: '0.0' };
  const better = delta > 0;
  return { dir: better ? 'up' : 'down', tone: better ? 'good' : 'bad', text: `${Math.abs(delta).toFixed(1)} pos` };
}

export function ComparisonToolbar({ draft, setDraft, applied, setApplied, onReloadCms, clientId, cms }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';
  const [filterOpen, setFilterOpen] = useState(false);
  const [cmsOpen, setCmsOpen] = useState(false);
  const [cmsKey, setCmsKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [cmsSaving, setCmsSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const set = (k, v) => setDraft(d => ({ ...d, [k]: v }));

  function pickPreset(days) {
    const next = { ...draft, days };
    setDraft(next);
    setFormError(null);
    if (days !== 'custom') setApplied(next);
  }

  function applyCustom() {
    if (draft.days === 'custom' && (!draft.start || !draft.end)) {
      setFormError('Pick both a start and an end date.');
      return;
    }
    setFormError(null);
    setApplied({ ...draft });
    setFilterOpen(false);
  }

  function resetAll() {
    setDraft(COMPARE_DEFAULTS);
    setApplied(COMPARE_DEFAULTS);
    setFormError(null);
    setFilterOpen(false);
  }

  async function saveCms(e) {
    e.preventDefault();
    setCmsSaving(true);
    try {
      const res = await api.put(`/api/clients/${clientId}/cms`, { cmsApiKey: cmsKey });
      toast(
        res.data.connected ? `Connected ${res.data.platform} successfully.` : 'CMS key removed.',
        { type: 'success', title: 'CMS Updated' }
      );
      setCmsKey('');
      setCmsOpen(false);
      onReloadCms?.();
    } catch (err) {
      toast(errText(err, 'Could not verify CMS API key.'), { type: 'error', title: 'CMS Error' });
    } finally {
      setCmsSaving(false);
    }
  }

  async function removeCms() {
    setCmsSaving(true);
    try {
      await api.put(`/api/clients/${clientId}/cms`, { cmsApiKey: '' });
      toast('Removed CMS API key.', { type: 'success' });
      setCmsOpen(false);
      onReloadCms?.();
    } catch (err) {
      toast(errText(err), { type: 'error' });
    } finally {
      setCmsSaving(false);
    }
  }

  const hasCustomThresholds =
    Number(applied.positionDelta) !== COMPARE_DEFAULTS.positionDelta ||
    Number(applied.clickPct) !== COMPARE_DEFAULTS.clickPct ||
    Number(applied.minClicks) !== COMPARE_DEFAULTS.minClicks ||
    Number(applied.minImpressions) !== COMPARE_DEFAULTS.minImpressions ||
    applied.blogOnly !== COMPARE_DEFAULTS.blogOnly ||
    applied.country !== COMPARE_DEFAULTS.country;

  return (
    <div className="panel" style={{ padding: '12px 16px', marginBottom: 16 }}>
      <div className="controls-row" style={{ justifyContent: 'space-between' }}>
        <div className="controls-row">
          <div className="ui-tabs ui-tabs-sm">
            {PRESETS.map(([v, label]) => (
              <button
                key={v}
                type="button"
                className={`ui-tab ${draft.days === v ? 'active' : ''}`}
                onClick={() => pickPreset(v)}
              >
                {label}
              </button>
            ))}
          </div>

          {draft.days === 'custom' && (
            <div className="date-inputs">
              <input type="date" value={draft.start} max={yesterday()} onChange={e => set('start', e.target.value)} />
              <span className="muted-sm">to</span>
              <input type="date" value={draft.end} max={yesterday()} onChange={e => set('end', e.target.value)} />
              <button type="button" className="btn btn-sm" onClick={applyCustom}>Apply</button>
            </div>
          )}

          <select
            className="client-switcher"
            aria-label="Search region filter"
            value={draft.country}
            onChange={e => {
              const next = { ...draft, country: e.target.value };
              setDraft(next);
              if (next.days !== 'custom' || (next.start && next.end)) setApplied(next);
            }}
          >
            {COUNTRY_FILTERS.map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </div>

        <div className="controls-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFilterOpen(true)}>
            <SlidersHorizontal size={13} /> Thresholds
            {hasCustomThresholds && <Badge tone="accent">Active</Badge>}
          </button>

          {hasCustomThresholds && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetAll} title="Reset filters">
              <RotateCcw size={13} /> Reset
            </button>
          )}

          {isAdmin && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCmsOpen(true)}>
              <KeyRound size={13} /> {cms?.connected ? 'CMS Key' : 'Connect CMS'}
            </button>
          )}
        </div>
      </div>

      {formError && <div className="alert alert-error" style={{ marginTop: 10, marginBottom: 0 }}>{formError}</div>}

      <Modal
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Comparison Thresholds"
        subtitle="Control sensitivity for Search Console query and page movers"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetAll}>Reset defaults</button>
            <button type="button" className="btn btn-sm" onClick={applyCustom}>Apply filters</button>
          </>
        }
      >
        <div className="grid grid-2">
          <div className="form-group">
            <label>Position delta (±)</label>
            <input type="number" min="1" max="50" value={draft.positionDelta} onChange={e => set('positionDelta', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Clicks change (±%)</label>
            <input type="number" min="1" max="100" value={draft.clickPct} onChange={e => set('clickPct', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Minimum clicks</label>
            <input type="number" min="1" value={draft.minClicks} onChange={e => set('minClicks', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Minimum impressions</label>
            <input type="number" min="1" value={draft.minImpressions} onChange={e => set('minImpressions', e.target.value)} />
          </div>
        </div>
        <label className="check-row">
          <input type="checkbox" checked={draft.blogOnly} onChange={e => set('blogOnly', e.target.checked)} />
          Filter pages movers to `/blog` URLs only
        </label>
      </Modal>

      <Modal
        open={cmsOpen}
        onClose={() => setCmsOpen(false)}
        title="Webflow / WordPress API Key"
        subtitle="Connect your client's CMS to track published & updated content in Work Done"
        size="sm"
        footer={
          <>
            {cms?.connected && (
              <button type="button" className="btn btn-danger btn-sm" disabled={cmsSaving} onClick={removeCms}>
                Remove key
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCmsOpen(false)}>Cancel</button>
            <button type="submit" form="cms-key-modal-form" className="btn btn-sm" disabled={cmsSaving || !cmsKey.trim()}>
              {cmsSaving ? 'Verifying…' : 'Verify & save'}
            </button>
          </>
        }
      >
        <form id="cms-key-modal-form" onSubmit={saveCms}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>API key or Application Password</label>
            <div className="input-with-toggle">
              <input
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                value={cmsKey}
                onChange={e => setCmsKey(e.target.value)}
                placeholder="Webflow Site Token, or WordPress username:app_password"
              />
              <button type="button" className="input-toggle" onClick={() => setShowKey(s => !s)}>
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <p className="form-hint">
              Webflow requires <code>sites:read</code>, <code>pages:read</code>, <code>cms:read</code>. WordPress requires <code>username:application_password</code>.
            </p>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function ComparisonKpis({ state, traffic = [] }) {
  if (state.loading) return <KpiSkeletonGrid count={7} />;
  if (state.error) return <div className="alert alert-error">{state.error}</div>;
  if (!state.data) return null;

  const { totals: t, range: r } = state.data;
  const sM = pctMeta(t.sessions.changePct);
  const uM = pctMeta(t.users.changePct);
  const kM = pctMeta(t.keyEvents.changePct);
  const cM = pctMeta(t.clicks.changePct);
  const iM = pctMeta(t.impressions.changePct);
  const ctrM = pctMeta(t.ctr.changePct);
  const posM = posMeta(t.position.delta);

  const sessionSpark = traffic.map(d => ({ value: d.sessions }));
  const userSpark = traffic.map(d => ({ value: d.users }));
  const convSpark = traffic.map(d => ({ value: d.conversions }));

  const cmpSub = `${formatDay(r.prevStart)} – ${formatDay(r.prevEnd)}`;

  return (
    <div className="kpi-grid-modern">
      <KpiCard
        label="Sessions"
        value={num(t.sessions.cur)}
        previousLabel={`vs ${num(t.sessions.prev)} (${cmpSub})`}
        deltaText={sM.text}
        dir={sM.dir}
        tone={sM.tone}
        sparkline={sessionSpark}
        tooltip="Total GA4 website sessions in the selected window compared to the prior equal-length period."
      />
      <KpiCard
        label="Active Users"
        value={num(t.users.cur)}
        previousLabel={`vs ${num(t.users.prev)}`}
        deltaText={uM.text}
        dir={uM.dir}
        tone={uM.tone}
        sparkline={userSpark}
        accentColor="var(--chart-2)"
        tooltip="Unique active users recorded by Google Analytics 4."
      />
      <KpiCard
        label="Key Events"
        value={num(t.keyEvents.cur)}
        previousLabel={`vs ${num(t.keyEvents.prev)}`}
        deltaText={kM.text}
        dir={kM.dir}
        tone={kM.tone}
        sparkline={convSpark}
        accentColor="var(--chart-3)"
        tooltip="GA4 conversion events marked as Key Events."
      />
      <KpiCard
        label="Search Clicks"
        value={num(t.clicks.cur)}
        previousLabel={`vs ${num(t.clicks.prev)}`}
        deltaText={cM.text}
        dir={cM.dir}
        tone={cM.tone}
        tooltip="Organic clicks from Google Search Console (window auto-shifted for 3-day GSC lag)."
      />
      <KpiCard
        label="Impressions"
        value={num(t.impressions.cur)}
        previousLabel={`vs ${num(t.impressions.prev)}`}
        deltaText={iM.text}
        dir={iM.dir}
        tone={iM.tone}
        tooltip="Times your pages appeared in Google Search results."
      />
      <KpiCard
        label="Avg CTR"
        value={`${dec(t.ctr.cur)}%`}
        previousLabel={`vs ${dec(t.ctr.prev)}%`}
        deltaText={ctrM.text}
        dir={ctrM.dir}
        tone={ctrM.tone}
        tooltip="Click-through rate = Clicks / Impressions."
      />
      <KpiCard
        label="Avg Position"
        value={dec(t.position.cur)}
        previousLabel={`vs ${dec(t.position.prev)}`}
        deltaText={posM.text}
        dir={posM.dir}
        tone={posM.tone}
        tooltip="Average ranking position in Google Search (lower number is higher rank)."
      />
    </div>
  );
}

export function WorkDonePanel({ workDone, compact = false }) {
  const published = workDone?.published || [];
  const updated = workDone?.updated || [];

  const columns = [
    {
      key: 'title',
      label: 'Content',
      render: row => (
        <div>
          <a
            href={row.url}
            target="_blank"
            rel="noreferrer"
            style={{ fontWeight: 500, color: 'var(--text)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            {row.title}
            <ExternalLink size={12} style={{ color: 'var(--text-dim)', flexShrink: 0 }} />
          </a>
          <div className="muted-sm mono" style={{ fontSize: 11 }}>{shortUrl(row.url)}</div>
        </div>
      ),
    },
    { key: 'type', label: 'Type', render: row => <Badge tone="neutral">{row.type}</Badge> },
    { key: 'date', label: 'Date', align: 'right', render: row => <span className="muted-sm">{row.date ? formatDay(row.date) : '—'}</span> },
  ];

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">
            Work Done {workDone?.platform ? `· ${workDone.platform === 'webflow' ? 'Webflow' : 'WordPress'}` : ''}
          </h3>
          <p className="panel-subtitle">
            {workDone?.connected
              ? `${published.length} published and ${updated.length} updated in this period`
              : 'Connect a Webflow or WordPress API key to track newly published & optimized pages'}
          </p>
        </div>
        {workDone?.connected && (
          <div className="controls-row" style={{ gap: 6 }}>
            <Badge tone="good">{published.length} Published</Badge>
            <Badge tone="accent">{updated.length} Updated</Badge>
          </div>
        )}
      </div>

      {workDone?.error && <div className="alert alert-error">Could not fetch CMS changes: {workDone.error}</div>}

      {workDone?.connected && !workDone?.error && (
        compact ? (
          <div className="grid grid-2">
            <div className="why-box">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Published ({published.length})</div>
              {published.length === 0 ? (
                <p className="muted-sm" style={{ margin: 0 }}>None in this period.</p>
              ) : (
                published.slice(0, 5).map((item, i) => (
                  <div key={i} style={{ padding: '6px 0', borderBottom: i < Math.min(4, published.length - 1) ? '1px solid var(--border)' : 'none' }}>
                    <a href={item.url} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', textDecoration: 'none' }}>
                      {item.title}
                    </a>
                    <div className="muted-sm">{item.type} · {formatDay(item.date)}</div>
                  </div>
                ))
              )}
            </div>
            <div className="why-box">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Updated / Optimized ({updated.length})</div>
              {updated.length === 0 ? (
                <p className="muted-sm" style={{ margin: 0 }}>None in this period.</p>
              ) : (
                updated.slice(0, 5).map((item, i) => (
                  <div key={i} style={{ padding: '6px 0', borderBottom: i < Math.min(4, updated.length - 1) ? '1px solid var(--border)' : 'none' }}>
                    <a href={item.url} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', textDecoration: 'none' }}>
                      {item.title}
                    </a>
                    <div className="muted-sm">{item.type} · {formatDay(item.date)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-2">
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Published ({published.length})</div>
              <DataTable
                columns={columns}
                rows={published}
                pageSize={6}
                searchable={published.length > 5}
                emptyTitle="No new content published"
                emptyDescription="No new pages or posts were published in this date window."
              />
            </div>
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Updated / Optimized ({updated.length})</div>
              <DataTable
                columns={columns}
                rows={updated}
                pageSize={6}
                searchable={updated.length > 5}
                emptyTitle="No existing pages updated"
                emptyDescription="No existing pages or posts were modified in this date window."
              />
            </div>
          </div>
        )
      )}
    </div>
  );
}

export default function Changes({ state }) {
  const [moverTab, setMoverTab] = useState('qUp');
  const [selectedMover, setSelectedMover] = useState(null);

  if (state.loading || !state.data) return null;

  const { queries, pages, explanations, gscRange, range } = state.data;

  const tabs = [
    { value: 'qUp', label: 'Queries Ranking Up', count: queries.positionUp.length },
    { value: 'qDown', label: 'Queries Ranking Down', count: queries.positionDown.length },
    { value: 'qWin', label: 'Query Click Gains', count: queries.clickWinners.length },
    { value: 'qLose', label: 'Query Click Drops', count: queries.clickLosers.length },
    { value: 'pWin', label: 'Page Gains', count: pages.clickWinners.length },
    { value: 'pLose', label: 'Page Drops', count: pages.clickLosers.length },
  ];

  const isPage = moverTab === 'pWin' || moverTab === 'pLose';
  const isPos = moverTab === 'qUp' || moverTab === 'qDown';
  const activeRows = {
    qUp: queries.positionUp,
    qDown: queries.positionDown,
    qWin: queries.clickWinners,
    qLose: queries.clickLosers,
    pWin: pages.clickWinners,
    pLose: pages.clickLosers,
  }[moverTab] || [];

  const columns = [
    {
      key: 'key',
      label: isPage ? 'Page URL' : 'Search Query',
      render: row => (
        <div>
          <div style={{ fontWeight: 500 }} className={isPage ? 'mono' : ''}>
            {isPage ? shortUrl(row.key) : row.key}
          </div>
          {row.why && (
            <div className="muted-sm">
              {row.why.cause} · {row.why.confidence} confidence
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'clicks',
      label: 'Clicks',
      align: 'right',
      render: row => (
        <span>
          <strong>{num(row.clicks)}</strong> <span className="muted-sm">({num(row.prevClicks)})</span>
        </span>
      ),
    },
    {
      key: 'clickChangePct',
      label: 'Click Δ',
      align: 'right',
      render: row => {
        const m = pctMeta(row.clickChangePct);
        return <Badge tone={m.tone === 'flat' ? 'neutral' : m.tone}>{pct(row.clickChangePct)}</Badge>;
      },
    },
    {
      key: 'position',
      label: isPos ? 'Pos Change' : 'Position',
      align: 'right',
      render: row => (
        <span>
          {dec(row.prevPosition)} → <strong>{dec(row.position)}</strong>
        </span>
      ),
    },
  ];

  return (
    <div className="grid" style={{ gap: 16 }}>
      {explanations?.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Period Diagnostics</h3>
              <p className="panel-subtitle">
                {formatDay(range.start)} – {formatDay(range.end)} vs {formatDay(range.prevStart)} – {formatDay(range.prevEnd)}
                {gscRange?.shiftedDays > 0 ? ` · GSC shifted ${gscRange.shiftedDays}d earlier (${formatDay(gscRange.start)} – ${formatDay(gscRange.end)})` : ''}
              </p>
            </div>
          </div>
          <div className="grid grid-3">
            {explanations.map((e, i) => (
              <div key={i} className="why-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <strong style={{ fontSize: 13 }}>{e.metric}</strong>
                  <Badge tone={e.confidence === 'high' ? 'good' : e.confidence === 'medium' ? 'accent' : 'neutral'}>
                    {e.confidence}
                  </Badge>
                </div>
                <p className="muted-sm" style={{ margin: 0, color: 'var(--text-secondary)' }}>{e.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Query Click Movers</h3>
            <p className="panel-subtitle">Top gaining and losing queries in the selected window</p>
          </div>
        </div>
        <QueryMoversChart winners={queries.clickWinners} losers={queries.clickLosers} />
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Movers Breakdown</h3>
            <p className="panel-subtitle">Click any row for full metric deltas and rule-based reasoning</p>
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <Tabs items={tabs} value={moverTab} onChange={setMoverTab} size="sm" />
        </div>
        <DataTable
          columns={columns}
          rows={activeRows}
          rowKey={r => r.key}
          searchPlaceholder={isPage ? 'Filter pages…' : 'Filter queries…'}
          csvFilename={`seo-movers-${moverTab}.csv`}
          pageSize={10}
          onRowClick={setSelectedMover}
          emptyTitle="No movers crossed threshold"
          emptyDescription="Adjust your Thresholds filter above to inspect smaller changes."
        />
      </div>

      <Modal
        open={!!selectedMover}
        onClose={() => setSelectedMover(null)}
        title={selectedMover?.key || 'Mover details'}
        subtitle="Period-over-period Search Console performance"
        size="sm"
      >
        {selectedMover && (
          <div className="grid" style={{ gap: 12 }}>
            <div className="grid grid-2">
              <div className="why-box">
                <div className="eyebrow">Clicks</div>
                <div className="kpi-num tabular" style={{ fontSize: 20, marginTop: 4 }}>
                  {num(selectedMover.prevClicks)} → {num(selectedMover.clicks)}
                </div>
                <div className="muted-sm">{pct(selectedMover.clickChangePct)}</div>
              </div>
              <div className="why-box">
                <div className="eyebrow">Impressions</div>
                <div className="kpi-num tabular" style={{ fontSize: 20, marginTop: 4 }}>
                  {num(selectedMover.prevImpressions)} → {num(selectedMover.impressions)}
                </div>
              </div>
              <div className="why-box">
                <div className="eyebrow">Avg Position</div>
                <div className="kpi-num tabular" style={{ fontSize: 20, marginTop: 4 }}>
                  {dec(selectedMover.prevPosition)} → {dec(selectedMover.position)}
                </div>
              </div>
              <div className="why-box">
                <div className="eyebrow">Position Shift</div>
                <div className="kpi-num tabular" style={{ fontSize: 20, marginTop: 4 }}>
                  {selectedMover.positionDelta == null ? '—' : `${selectedMover.positionDelta > 0 ? '+' : ''}${dec(selectedMover.positionDelta)}`}
                </div>
              </div>
            </div>
            {selectedMover.why && (
              <div className="why-box">
                <div className="eyebrow" style={{ marginBottom: 4 }}>Likely Cause ({selectedMover.why.confidence} confidence)</div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{selectedMover.why.cause}</div>
                {selectedMover.why.note && <p className="muted-sm" style={{ marginTop: 4 }}>{selectedMover.why.note}</p>}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
