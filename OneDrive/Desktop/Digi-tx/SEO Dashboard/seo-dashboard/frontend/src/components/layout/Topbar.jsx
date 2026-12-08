import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Bell, ChevronRight, Menu, Moon, Sun, Plus } from 'lucide-react';
import { useAuth, useToast } from '../../hooks/useAppContexts';

export default function Topbar({ theme, setTheme, clients = [], onOpenMobile }) {
  const { user } = useAuth();
  const { toasts } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const { clientId } = useParams();
  const [notifOpen, setNotifOpen] = useState(false);
  const popRef = useRef(null);

  useEffect(() => {
    if (!notifOpen) return;
    const onDoc = e => {
      if (popRef.current && !popRef.current.contains(e.target)) setNotifOpen(false);
    };
    const onKey = e => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [notifOpen]);

  const activeClient = clientId ? clients.find(c => String(c.id) === String(clientId)) : null;

  let pageLabel = 'Overview';
  if (location.pathname === '/') pageLabel = 'Clients';
  else if (location.pathname === '/add') pageLabel = 'Add Client';
  else if (location.pathname === '/users') pageLabel = 'Team & Access';
  else if (location.pathname === '/digests') pageLabel = 'SEO Reports';
  else if (location.pathname.startsWith('/dashboard/')) pageLabel = activeClient?.name || 'Client Dashboard';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn icon-btn-bordered mobile-only"
          onClick={onOpenMobile}
          aria-label="Open navigation"
        >
          <Menu size={16} />
        </button>

        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Workspace</Link>
          <ChevronRight size={13} />
          {location.pathname.startsWith('/dashboard/') ? (
            <>
              <Link to="/" className="desktop-only">Clients</Link>
              <ChevronRight size={13} className="desktop-only" />
              <strong>{pageLabel}</strong>
            </>
          ) : (
            <strong>{pageLabel}</strong>
          )}
        </nav>
      </div>

      <div className="topbar-right" ref={popRef}>
        {clients.length > 0 && (
          <select
            className="client-switcher"
            aria-label="Switch client dashboard"
            value={clientId || ''}
            onChange={e => {
              if (e.target.value) navigate(`/dashboard/${e.target.value}`);
              else navigate('/');
            }}
          >
            <option value="">Jump to client…</option>
            {clients.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}

        {user?.role === 'admin' && location.pathname === '/' && (
          <button type="button" className="btn btn-sm desktop-only" onClick={() => navigate('/add')}>
            <Plus size={14} /> Add Client
          </button>
        )}

        <button
          type="button"
          className="icon-btn icon-btn-bordered"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <button
          type="button"
          className="icon-btn icon-btn-bordered"
          onClick={() => setNotifOpen(o => !o)}
          title="Recent activity"
          aria-label="Recent activity"
        >
          <Bell size={15} />
        </button>

        {notifOpen && (
          <div className="popover-menu" role="dialog" aria-label="Recent activity">
            <div className="eyebrow" style={{ marginBottom: 8 }}>Session Activity</div>
            {toasts.length === 0 ? (
              <p className="muted-sm" style={{ margin: '6px 0' }}>
                No recent notifications in this session. Actions like refreshes, saves, and report sends appear here.
              </p>
            ) : (
              toasts.slice().reverse().map(t => (
                <div key={t.id} className="popover-item">
                  <div style={{ fontWeight: 600 }}>{t.title || t.type.toUpperCase()}</div>
                  <div className="muted-sm">{t.message}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </header>
  );
}
