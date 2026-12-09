import { NavLink, Link } from 'react-router-dom';
import {
  LayoutGrid,
  FileText,
  Users,
  PlusCircle,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAppContexts';

export default function Sidebar({ collapsed, setCollapsed, setMobileOpen }) {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const navItems = [
    { to: '/', label: 'Clients', icon: LayoutGrid, end: true, section: 'Workspace' },
    ...(isAdmin
      ? [
          { to: '/digests', label: 'SEO Reports', icon: FileText, section: 'Administration' },
          { to: '/add', label: 'Add Client', icon: PlusCircle, section: 'Administration' },
          { to: '/users', label: 'Team & Access', icon: Users, section: 'Administration' },
        ]
      : []),
  ];

  const workspaceLinks = navItems.filter(i => i.section === 'Workspace');
  const adminLinks = navItems.filter(i => i.section === 'Administration');

  const renderLink = item => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
        onClick={() => setMobileOpen(false)}
      >
        <Icon size={17} />
        <span className="nav-text">{item.label}</span>
        <span className="sidebar-tooltip">{item.label}</span>
      </NavLink>
    );
  };

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="sidebar-head">
        <Link to="/" className="brand-link" onClick={() => setMobileOpen(false)}>
          <span className="brand-mark">S</span>
          <span className="brand-title">SEO Command</span>
        </Link>

        <button
          type="button"
          className="icon-btn desktop-only"
          onClick={() => setCollapsed(c => !c)}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>

        <button
          type="button"
          className="icon-btn mobile-only"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X size={16} />
        </button>
      </div>

      <nav className="sidebar-nav">
        <div className="sidebar-section-label">Workspace</div>
        {workspaceLinks.map(renderLink)}

        {adminLinks.length > 0 && (
          <>
            <div className="sidebar-section-label" style={{ marginTop: 10 }}>Administration</div>
            {adminLinks.map(renderLink)}
          </>
        )}
      </nav>

      {user && (
        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="avatar-chip">{user.username?.slice(0, 2) || 'U'}</span>
            <div className="sidebar-user-meta">
              <div className="sidebar-username">{user.username}</div>
              <span className={`role-badge ${user.role}`}>{user.role}</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={logout}
              title="Log out"
              aria-label="Log out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
