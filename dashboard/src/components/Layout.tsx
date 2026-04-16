import { Outlet, NavLink, useLocation } from 'react-router-dom';

const navItems = [
  { label: 'Overview', path: '/', icon: '📊' },
  { label: 'Job History', path: '/jobs', icon: '📋' },
  { label: 'Cost Intelligence', path: '/costs', icon: '💰' },
];

const configItems = [
  { label: 'API Keys', path: '/keys', icon: '🔑' },
  { label: 'Audit Log', path: '/audit', icon: '📜' },
];

export default function Layout() {
  const location = useLocation();

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">🤖</div>
          <div className="sidebar-logo-text">
            <span>AI CI/CD</span> Agent
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Dashboard</div>
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `nav-link ${isActive && location.pathname === item.path ? 'active' : ''}`}
              end
            >
              <span className="icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}

          <div className="nav-section-label" style={{ marginTop: 16 }}>Configuration</div>
          {configItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <span className="icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16, marginTop: 'auto' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            AI CI/CD Agent v1.0.0
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
            Ship faster without fear
          </div>
        </div>
      </aside>

      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
