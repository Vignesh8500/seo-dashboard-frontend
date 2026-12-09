import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  Send,
  Sparkles,
  BarChart3,
  Search as SearchIcon,
  Globe,
  FileText,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../api';
import { useToast } from '../hooks/useAppContexts';
import { addToRecentClients } from '../utils/recentClients';
import { num, dec, pct, errText, COMPARE_DEFAULTS } from '../utils/format';
import WorldMap from '../WorldMap';
import Changes, { ComparisonKpis, ComparisonToolbar, WorkDonePanel } from '../components/Changes';
import TrafficTrendChart from '../components/charts/TrafficTrendChart';
import AcquisitionBarChart from '../components/charts/AcquisitionBarChart';
import DeviceDonutChart from '../components/charts/DeviceDonutChart';
import EventsBarChart from '../components/charts/EventsBarChart';
import DataTable from '../components/ui/DataTable';
import Tabs from '../components/ui/Tabs';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { CardSkeleton, KpiSkeletonGrid } from '../components/ui/Skeleton';

export default function Dashboard() {
  const { clientId } = useParams();
  const { toast } = useToast();
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // Shared live comparison state (avoids duplicate requests across tabs)
  const [compareDraft, setCompareDraft] = useState(COMPARE_DEFAULTS);
  const [compareApplied, setCompareApplied] = useState(COMPARE_DEFAULTS);
  const [compareState, setCompareState] = useState({ loading: true, error: null, data: null });
  const [compareTick, setCompareTick] = useState(0);

  // Detail modal for blog page row inspection
  const [selectedBlog, setSelectedBlog] = useState(null);

  // Claude Q&A chat
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const chatEndRef = useRef(null);

  function loadSnapshot() {
    setState(prev => ({ ...prev, loading: true }));
    api.get(`/api/dashboard/${clientId}`)
      .then(res => {
        setState({ loading: false, error: null, data: res.data });
        addToRecentClients(clientId, res.data.client);
      })
      .catch(err =>
        setState({
          loading: false,
          error: errText(err, 'Failed to load data'),
          data: null,
        })
      );
  }

  useEffect(loadSnapshot, [clientId]);
  useEffect(() => {
    setMessages([]);
    setCompareDraft(COMPARE_DEFAULTS);
    setCompareApplied(COMPARE_DEFAULTS);
  }, [clientId]);

  useEffect(() => {
    let cancelled = false;
    setCompareState(s => ({ ...s, loading: true, error: null }));

    const params = {
      positionDelta: compareApplied.positionDelta,
      clickPct: compareApplied.clickPct,
      minClicks: compareApplied.minClicks,
      minImpressions: compareApplied.minImpressions,
      blogOnly: compareApplied.blogOnly,
      ...(compareApplied.country && compareApplied.country !== 'ALL' ? { country: compareApplied.country } : {}),
    };
    if (compareApplied.days === 'custom') {
      params.start = compareApplied.start;
      params.end = compareApplied.end;
    } else {
      params.days = compareApplied.days;
    }

    api.get(`/api/dashboard/${clientId}/compare`, { params })
      .then(res => {
        if (!cancelled) setCompareState({ loading: false, error: null, data: res.data });
      })
      .catch(err => {
        if (!cancelled) {
          setCompareState({
            loading: false,
            error: errText(err, 'Cannot reach the backend for live comparison.'),
            data: null,
          });
        }
      });

    return () => { cancelled = true; };
  }, [clientId, compareApplied, compareTick]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await api.post(`/api/dashboard/${clientId}/refresh`);
      loadSnapshot();
      setCompareTick(t => t + 1);
      toast('Snapshot refreshed from GA4, Search Console, Semrush & CMS.', { type: 'success', title: 'Data synced' });
    } catch (err) {
      const msg = errText(err, 'Refresh failed');
      setState(prev => ({ ...prev, error: msg }));
      toast(msg, { type: 'error', title: 'Refresh failed' });
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAsk(e) {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setMessages(prev => [...prev, { role: 'user', text: q }]);
    setQuestion('');
    setAsking(true);
    try {
      const res = await api.post(`/api/dashboard/${clientId}/ask`, { question: q });
      setMessages(prev => [...prev, { role: 'assistant', text: res.data.answer }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', text: `Error: ${errText(err, 'Request failed')}` }]);
    } finally {
      setAsking(false);
    }
  }

  const totalCountrySessions = useMemo(
    () => (state.data?.data?.countries || []).reduce((s, c) => s + (c.sessions || 0), 0) || 1,
    [state.data]
  );

  if (state.loading) {
    return (
      <div className="grid" style={{ gap: 16 }}>
        <KpiSkeletonGrid count={4} />
        <CardSkeleton height={260} />
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="panel">
        <Link to="/" className="muted-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 12, textDecoration: 'none' }}>
          <ArrowLeft size={14} /> All clients
        </Link>
        <div className="alert alert-error">{state.error}</div>
        <button type="button" className="btn btn-sm" onClick={handleRefresh} disabled={refreshing}>
          {refreshing ? <><span className="spinner" /> Fetching data…</> : <><RefreshCw size={14} /> Run refresh now</>}
        </button>
      </div>
    );
  }

  const { client, cms, data, insights, updatedAt } = state.data;
  const activeWorkDone = compareState.data?.workDone || data.workDone;

  const queryColumns = [
    { key: 'query', label: 'Query', sortValue: r => r.keys?.[0] || '', render: r => <span style={{ fontWeight: 500 }}>{r.keys?.[0]}</span> },
    { key: 'clicks', label: 'Clicks', align: 'right', render: r => num(r.clicks) },
    { key: 'impressions', label: 'Impr.', align: 'right', render: r => num(r.impressions), hideOnMobile: true },
    { key: 'ctr', label: 'CTR', align: 'right', render: r => `${dec((r.ctr || 0) * 100)}%`, hideOnMobile: true },
    { key: 'position', label: 'Avg Pos', align: 'right', render: r => dec(r.position) },
  ];

  const sourceColumns = [
    { key: 'source', label: 'Source', render: r => <span style={{ fontWeight: 500 }}>{r.source}</span> },
    { key: 'medium', label: 'Medium', render: r => <Badge tone="neutral">{r.medium}</Badge> },
    { key: 'sessions', label: 'Sessions', align: 'right', render: r => num(r.sessions) },
  ];

  const eventColumns = [
    { key: 'name', label: 'Event Name', render: r => <span className="mono">{r.name}</span> },
    { key: 'count', label: 'Count', align: 'right', render: r => num(r.count) },
  ];

  const countryColumns = [
    { key: 'country', label: 'Country', render: r => <span style={{ fontWeight: 500 }}>{r.country}</span> },
    { key: 'sessions', label: 'Sessions', align: 'right', render: r => num(r.sessions) },
    {
      key: 'share',
      label: 'Share',
      align: 'right',
      sortValue: r => r.sessions,
      csvValue: r => `${((r.sessions / totalCountrySessions) * 100).toFixed(1)}%`,
      render: r => `${((r.sessions / totalCountrySessions) * 100).toFixed(1)}%`,
    },
  ];

  const blogColumns = [
    {
      key: 'path',
      label: 'Blog Path',
      render: r => <span className="mono" style={{ fontWeight: 500 }}>{r.path}</span>,
    },
    { key: 'sessions', label: 'Sessions', align: 'right', render: r => num(r.sessions) },
    { key: 'pageViews', label: 'Views', align: 'right', render: r => num(r.pageViews), hideOnMobile: true },
    {
      key: 'topSource',
      label: 'Top Source',
      sortValue: r => r.topSources?.[0]?.name || '',
      csvValue: r => r.topSources?.[0]?.name || '',
      render: r => r.topSources?.[0] ? `${r.topSources[0].name} (${num(r.topSources[0].sessions)})` : '—',
      hideOnMobile: true,
    },
    {
      key: 'topKeyword',
      label: 'Top Keyword',
      sortValue: r => r.topKeywords?.[0]?.query || '',
      csvValue: r => r.topKeywords?.[0]?.query || '',
      render: r => r.topKeywords?.[0] ? `${r.topKeywords[0].query} (${num(r.topKeywords[0].clicks)})` : '—',
    },
  ];

  const linkedinColumns = [
    { key: 'name', label: 'Campaign', render: r => <span style={{ fontWeight: 500 }}>{r.name}</span> },
    { key: 'sessions', label: 'Sessions', align: 'right', render: r => num(r.sessions) },
    {
      key: 'sessionsChangePct',
      label: 'Change',
      align: 'right',
      render: r => <Badge tone={r.sessionsChangePct >= 0 ? 'good' : 'bad'}>{pct(r.sessionsChangePct)}</Badge>,
    },
    { key: 'engagementRate', label: 'Engaged', align: 'right', render: r => `${r.engagementRate}%`, hideOnMobile: true },
    { key: 'keyEvents', label: 'Key Events', align: 'right', render: r => num(r.keyEvents) },
  ];

  return (
    <div className="grid" style={{ gap: 16 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2>{client}</h2>
            {cms?.connected && (
              <Badge tone="accent">{cms.platform === 'webflow' ? 'Webflow Connected' : 'WordPress Connected'}</Badge>
            )}
            {data.semrushStatus === 'ok' && <Badge tone="good">Semrush</Badge>}
          </div>
          <p className="subtitle">Last snapshot sync {new Date(updatedAt).toLocaleString()}</p>
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={handleRefresh} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
          {refreshing ? 'Syncing…' : 'Refresh data'}
        </button>
      </div>

      {/* Section Navigation */}
      <div className="controls-row" style={{ justifyContent: 'space-between' }}>
        <Tabs
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { value: 'overview', label: 'Overview', icon: BarChart3 },
            { value: 'search', label: 'Search & Keywords', icon: SearchIcon },
            { value: 'traffic', label: 'Traffic & Geo', icon: Globe },
            { value: 'content', label: 'Blog & CMS Work', icon: FileText },
            { value: 'analyst', label: 'AI Analyst', icon: Sparkles },
          ]}
        />
      </div>

      {/* Global Date Range & Filter Bar */}
      {activeTab !== 'analyst' && (
        <ComparisonToolbar
          draft={compareDraft}
          setDraft={setCompareDraft}
          applied={compareApplied}
          setApplied={setCompareApplied}
          clientId={clientId}
          cms={cms}
          onReloadCms={() => {
            loadSnapshot();
            setCompareTick(t => t + 1);
          }}
        />
      )}

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid" style={{ gap: 16 }}>
          <ComparisonKpis state={compareState} traffic={data.traffic} />

          <div className="grid grid-12">
            <div className="panel col-span-8">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Traffic &amp; Engagement Trend</h3>
                  <p className="panel-subtitle">Toggle GA4 sessions, active users, and key events</p>
                </div>
              </div>
              <TrafficTrendChart traffic={data.traffic} />
            </div>

            <div className="panel col-span-4">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Device Distribution</h3>
                  <p className="panel-subtitle">Sessions by device category (28d)</p>
                </div>
              </div>
              <DeviceDonutChart devices={data.devices} />
            </div>
          </div>

          <WorkDonePanel workDone={activeWorkDone} compact />

          <div className="grid grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Acquisition Channels</h3>
                  <p className="panel-subtitle">Top traffic drivers (GA4 · 28d)</p>
                </div>
              </div>
              <AcquisitionBarChart channels={data.acquisition?.channels} />
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Top Search Queries</h3>
                  <p className="panel-subtitle">Search Console · last 28 days</p>
                </div>
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => setActiveTab('search')}>
                  View all
                </button>
              </div>
              <DataTable
                columns={queryColumns}
                rows={data.search || []}
                searchable={false}
                pageSize={5}
                emptyTitle="No query data yet"
                emptyDescription="Search Console queries will appear after the site accumulates impressions."
              />
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Claude Executive Summary</h3>
                <p className="panel-subtitle">AI analysis generated from your latest 28-day snapshot</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveTab('analyst')}>
                <Sparkles size={13} /> Ask follow-up questions
              </button>
            </div>
            <div className="insights-box">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{insights}</ReactMarkdown>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SEARCH & KEYWORDS */}
      {activeTab === 'search' && (
        <div className="grid" style={{ gap: 16 }}>
          <ComparisonKpis state={compareState} traffic={data.traffic} />
          <Changes state={compareState} />

          <div className="grid grid-12">
            <div className="panel col-span-8">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Top Search Queries (28 days)</h3>
                  <p className="panel-subtitle">Searchable &amp; exportable Google Search Console dataset</p>
                </div>
              </div>
              <DataTable
                columns={queryColumns}
                rows={data.search || []}
                defaultSort={{ key: 'clicks', dir: 'desc' }}
                csvFilename={`${client.toLowerCase().replace(/\s+/g, '-')}-top-queries.csv`}
                searchPlaceholder="Search queries…"
                pageSize={10}
              />
            </div>

            <div className="grid col-span-4" style={{ gap: 16, alignContent: 'start' }}>
              <div className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">Sitemap Status (GSC)</h3>
                </div>
                {!data.indexing ? (
                  <p className="muted-sm">No sitemap submitted.</p>
                ) : (
                  <div className="grid" style={{ gap: 8 }}>
                    <div className="why-box" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="muted-sm">URLs submitted</span>
                      <strong className="tabular">{num(data.indexing.submitted)}</strong>
                    </div>
                    <div className="why-box" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="muted-sm">Sitemaps found</span>
                      <strong className="tabular">{num(data.indexing.sitemapCount)}</strong>
                    </div>
                    {data.indexing.lastSubmitted && (
                      <div className="why-box" style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="muted-sm">Last submitted</span>
                        <span className="muted-sm">{new Date(data.indexing.lastSubmitted).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">Semrush Domain Overview</h3>
                </div>
                {data.semrushStatus === 'not_added' && <p className="muted-sm">Not configured for this client.</p>}
                {data.semrushStatus === 'error' && <div className="alert alert-error" style={{ margin: 0 }}>Could not fetch Semrush data.</div>}
                {data.semrushStatus === 'ok' && data.domain?.[0] && (
                  <div className="grid" style={{ gap: 8 }}>
                    {Object.entries(data.domain[0]).map(([k, v]) => (
                      <div key={k} className="why-box" style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="muted-sm">{k}</span>
                        <strong className="tabular">{v}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: TRAFFIC & GEO */}
      {activeTab === 'traffic' && (
        <div className="grid" style={{ gap: 16 }}>
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Daily Traffic, Users &amp; Conversions</h3>
                <p className="panel-subtitle">28-day GA4 time series</p>
              </div>
            </div>
            <TrafficTrendChart traffic={data.traffic} height={300} />
          </div>

          <div className="grid grid-12">
            <div className="panel col-span-7">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Readers by Country</h3>
                  <p className="panel-subtitle">Hover over bubbles or zoom to inspect regional traffic</p>
                </div>
              </div>
              {(!data.countries || data.countries.length === 0) ? (
                <p className="muted-sm">No location data yet.</p>
              ) : (
                <WorldMap countries={data.countries} />
              )}
            </div>

            <div className="panel col-span-5">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Country Breakdown</h3>
                  <p className="panel-subtitle">Top regions by GA4 sessions</p>
                </div>
              </div>
              <DataTable
                columns={countryColumns}
                rows={data.countries || []}
                defaultSort={{ key: 'sessions', dir: 'desc' }}
                csvFilename={`${client.toLowerCase().replace(/\s+/g, '-')}-countries.csv`}
                searchPlaceholder="Filter countries…"
                pageSize={7}
              />
            </div>
          </div>

          <div className="grid grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Source / Medium</h3>
                  <p className="panel-subtitle">Detailed acquisition breakdown</p>
                </div>
              </div>
              <DataTable
                columns={sourceColumns}
                rows={data.acquisition?.sources || []}
                defaultSort={{ key: 'sessions', dir: 'desc' }}
                searchPlaceholder="Filter sources…"
                pageSize={8}
              />
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Top Events (GA4)</h3>
                  <p className="panel-subtitle">Event volume across last 28 days</p>
                </div>
              </div>
              <EventsBarChart events={data.events} />
              <div style={{ marginTop: 14 }}>
                <DataTable
                  columns={eventColumns}
                  rows={data.events || []}
                  defaultSort={{ key: 'count', dir: 'desc' }}
                  searchPlaceholder="Filter events…"
                  pageSize={6}
                />
              </div>
            </div>
          </div>

          {compareState.data?.linkedin && (
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">LinkedIn Campaigns (Live Window)</h3>
                  <p className="panel-subtitle">
                    {num(compareState.data.linkedin.total.sessions)} total sessions · {num(compareState.data.linkedin.total.users)} users · {num(compareState.data.linkedin.total.keyEvents)} key events
                  </p>
                </div>
              </div>
              <DataTable
                columns={linkedinColumns}
                rows={compareState.data.linkedin.campaigns || []}
                searchPlaceholder="Filter campaigns…"
                pageSize={6}
                emptyTitle="No named LinkedIn campaigns"
                emptyDescription="LinkedIn visits without UTM campaign tags are counted in total sessions."
              />
            </div>
          )}
        </div>
      )}

      {/* TAB: BLOG & CMS WORK */}
      {activeTab === 'content' && (
        <div className="grid" style={{ gap: 16 }}>
          <WorkDonePanel workDone={activeWorkDone} />

          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Blog Pages Performance (28 days)</h3>
                <p className="panel-subtitle">Click any blog path to inspect top sources, devices, and ranking keywords</p>
              </div>
            </div>
            <DataTable
              columns={blogColumns}
              rows={data.blogPages || []}
              rowKey={r => r.path}
              defaultSort={{ key: 'sessions', dir: 'desc' }}
              csvFilename={`${client.toLowerCase().replace(/\s+/g, '-')}-blog-pages.csv`}
              searchPlaceholder="Filter blog paths…"
              pageSize={10}
              onRowClick={setSelectedBlog}
              emptyTitle="No /blog page data"
              emptyDescription="Pages starting with /blog will appear here once GA4 records traffic."
            />
          </div>
        </div>
      )}

      {/* TAB: AI ANALYST */}
      {activeTab === 'analyst' && (
        <div className="panel claude-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Claude SEO Analyst</h3>
              <p className="panel-subtitle">Grounded strictly in this client&apos;s latest 28-day GA4, GSC &amp; Semrush snapshot</p>
            </div>
          </div>

          <div className="claude-scroll-area scroll-area">
            <div className="insights-box">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{insights}</ReactMarkdown>
            </div>

            {messages.length > 0 && <div className="chat-divider">Follow-up Questions</div>}

            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble chat-${m.role}`}>
                {m.role === 'assistant' ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown> : m.text}
              </div>
            ))}
            {asking && (
              <div className="chat-bubble chat-assistant">
                <span className="spinner" />
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form className="chat-input-row" onSubmit={handleAsk}>
            <input
              value={question}
              onChange={e => setQuestion(e.target.value)}
              placeholder="Ask about this client's data — e.g. 'Which blog posts get the most organic clicks?'"
              disabled={asking}
            />
            <button className="btn btn-sm" type="submit" disabled={asking || !question.trim()}>
              <Send size={14} /> Ask
            </button>
          </form>
        </div>
      )}

      {/* Blog Page Detail Modal */}
      <Modal
        open={!!selectedBlog}
        onClose={() => setSelectedBlog(null)}
        title={selectedBlog?.path || 'Blog Page'}
        subtitle={selectedBlog ? `${num(selectedBlog.sessions)} sessions · ${num(selectedBlog.pageViews)} views (28d)` : ''}
        size="md"
      >
        {selectedBlog && (
          <div className="grid grid-3">
            <div className="why-box">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Top Sources</div>
              {selectedBlog.topSources?.length ? selectedBlog.topSources.map((s, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12.5 }}>
                  <span>{s.name}</span>
                  <strong className="tabular">{num(s.sessions)}</strong>
                </div>
              )) : <span className="muted-sm">No data</span>}
            </div>
            <div className="why-box">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Devices</div>
              {selectedBlog.topDevices?.length ? selectedBlog.topDevices.map((d, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12.5 }}>
                  <span style={{ textTransform: 'capitalize' }}>{d.name}</span>
                  <strong className="tabular">{num(d.sessions)}</strong>
                </div>
              )) : <span className="muted-sm">No data</span>}
            </div>
            <div className="why-box">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Top Keywords (GSC)</div>
              {selectedBlog.topKeywords?.length ? selectedBlog.topKeywords.map((k, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', fontSize: 12.5 }}>
                  <span style={{ wordBreak: 'break-word' }}>{k.query}</span>
                  <strong className="tabular">{num(k.clicks)}</strong>
                </div>
              )) : <span className="muted-sm">No keyword clicks</span>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
