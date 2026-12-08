import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, ChevronRight, Trash2, Clock, Search, Globe } from 'lucide-react';
import api from '../api';
import { useAuth, useToast } from '../hooks/useAppContexts';
import { getRecentClients } from '../utils/recentClients';
import { errText } from '../utils/format';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import { KpiSkeletonGrid } from '../components/ui/Skeleton';
import Tabs from '../components/ui/Tabs';

export default function ClientList() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';
  const [clients, setClients] = useState(null);
  const [error, setError] = useState(null);
  const [recent, setRecent] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  function loadClients() {
    api.get('/api/clients')
      .then(res => {
        setClients(res.data);
        setError(null);
      })
      .catch(() => setError('Could not load clients. Is the backend running?'));
  }

  useEffect(() => {
    loadClients();
    setRecent(getRecentClients());
  }, []);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/api/clients/${deleteTarget.id}`);
      toast(`Deleted "${deleteTarget.name}".`, { type: 'success', title: 'Client removed' });
      setDeleteTarget(null);
      loadClients();
    } catch (err) {
      toast(errText(err, 'Could not delete client.'), { type: 'error', title: 'Delete failed' });
    } finally {
      setDeleting(false);
    }
  }

  const visibleRecent = useMemo(() => {
    if (!clients) return [];
    return recent.filter(r => clients.some(c => String(c.id) === String(r.id)));
  }, [clients, recent]);

  const filteredClients = useMemo(() => {
    if (!clients) return [];
    const q = search.trim().toLowerCase();
    return clients.filter(c => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [clients, search, statusFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Clients</h2>
          <p className="subtitle">Select a property to open live GA4, Search Console, Semrush &amp; CMS analytics</p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-sm" onClick={() => navigate('/add')}>
            <Plus size={15} /> Add Client
          </button>
        )}
      </div>

      {visibleRecent.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div className="eyebrow" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <Clock size={12} /> Recently viewed
          </div>
          <div className="client-grid">
            {visibleRecent.map(r => (
              <div
                key={r.id}
                className="client-card"
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/dashboard/${r.id}`)}
                onKeyDown={e => e.key === 'Enter' && navigate(`/dashboard/${r.id}`)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div className="client-name">{r.name}</div>
                  <Badge tone="accent">Recent</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {!clients && !error && <KpiSkeletonGrid count={4} />}

      {clients && clients.length === 0 && (
        <EmptyState
          icon={Globe}
          title="No clients added yet"
          description={isAdmin ? 'Connect your first GA4 & Search Console property to start tracking.' : 'Ask an admin to assign client properties to your account.'}
          action={isAdmin ? <button type="button" className="btn btn-sm" onClick={() => navigate('/add')}><Plus size={14} /> Add your first client</button> : null}
        />
      )}

      {clients && clients.length > 0 && (
        <>
          <div className="dt-toolbar" style={{ marginBottom: 14 }}>
            <div className="dt-search">
              <Search size={14} className="dt-search-icon" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search clients…"
              />
            </div>

            <Tabs
              size="sm"
              value={statusFilter}
              onChange={setStatusFilter}
              items={[
                { value: 'all', label: 'All', count: clients.length },
                { value: 'verified', label: 'Verified', count: clients.filter(c => c.status === 'verified').length },
                { value: 'pending', label: 'Pending', count: clients.filter(c => c.status !== 'verified').length },
              ]}
            />
          </div>

          {filteredClients.length === 0 ? (
            <EmptyState
              title="No matching clients"
              description="Adjust your search term or status filter."
            />
          ) : (
            <div className="client-grid">
              {filteredClients.map(c => (
                <div
                  key={c.id}
                  className="client-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/dashboard/${c.id}`)}
                  onKeyDown={e => e.key === 'Enter' && navigate(`/dashboard/${c.id}`)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div className="client-name">{c.name}</div>
                    {isAdmin && (
                      <button
                        type="button"
                        className="icon-btn"
                        title="Delete client"
                        aria-label={`Delete ${c.name}`}
                        onClick={e => {
                          e.stopPropagation();
                          setDeleteTarget(c);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Badge tone={c.status === 'verified' ? 'good' : 'warning'}>{c.status}</Badge>
                    <span className="muted-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      Open <ChevronRight size={14} />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        busy={deleting}
        tone="danger"
        title="Delete client"
        message={`Delete "${deleteTarget?.name}"? This removes all stored snapshots and analytics history for this property.`}
        confirmLabel="Delete client"
      />
    </div>
  );
}
