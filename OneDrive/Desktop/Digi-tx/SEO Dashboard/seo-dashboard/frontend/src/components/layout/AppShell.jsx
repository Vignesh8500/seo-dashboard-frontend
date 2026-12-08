import { useEffect, useState } from 'react';
import api from '../../api';
import { useAuth } from '../../hooks/useAppContexts';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppShell({ theme, setTheme, children }) {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('seo-sidebar-collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clients, setClients] = useState([]);

  useEffect(() => {
    localStorage.setItem('seo-sidebar-collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api.get('/api/clients')
      .then(res => { if (!cancelled) setClients(res.data || []); })
      .catch(() => { /* individual pages surface connection errors */ });
    return () => { cancelled = true; };
  }, [user]);

  return (
    <div className={`workspace-shell ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'mobile-nav-open' : ''}`}>
      <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        setMobileOpen={setMobileOpen}
      />
      <div className="workspace-main">
        <Topbar
          theme={theme}
          setTheme={setTheme}
          clients={clients}
          onOpenMobile={() => setMobileOpen(true)}
        />
        <main className="page-container page-enter">{children}</main>
      </div>
    </div>
  );
}
