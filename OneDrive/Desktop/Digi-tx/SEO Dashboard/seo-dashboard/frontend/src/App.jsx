import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import { ToastProvider } from './components/ui/ToastContext';
import { useAuth } from './hooks/useAppContexts';
import AppShell from './components/layout/AppShell';
import { CardSkeleton, KpiSkeletonGrid } from './components/ui/Skeleton';

const Login = lazy(() => import('./pages/Login'));
const ClientList = lazy(() => import('./pages/ClientList'));
const AddClient = lazy(() => import('./pages/AddClient'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Users = lazy(() => import('./pages/Users'));
const Digests = lazy(() => import('./pages/Digests'));

function PageFallback() {
  return (
    <div className="grid" style={{ gap: 16 }}>
      <KpiSkeletonGrid count={4} />
      <CardSkeleton height={240} />
    </div>
  );
}

function RequireAuth({ children, adminOnly = false, theme, setTheme }) {
  const { user, loading, bootError, retry } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-container" style={{ paddingTop: 48 }}>
        <PageFallback />
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="login-shell">
        <div className="panel login-card" style={{ textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 6px' }}>Cannot reach the server</h3>
          <p className="subtitle" style={{ marginBottom: 16 }}>
            If the backend has been idle, it can take up to a minute to wake up.
          </p>
          <button type="button" className="btn" onClick={retry}>Try again</button>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/" replace />;

  return (
    <AppShell theme={theme} setTheme={setTheme}>
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
    </AppShell>
  );
}

export default function App() {
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <Suspense fallback={<PageFallback />}>
                  <Login theme={theme} setTheme={setTheme} />
                </Suspense>
              }
            />
            <Route path="/" element={<RequireAuth theme={theme} setTheme={setTheme}><ClientList /></RequireAuth>} />
            <Route path="/add" element={<RequireAuth adminOnly theme={theme} setTheme={setTheme}><AddClient /></RequireAuth>} />
            <Route path="/users" element={<RequireAuth adminOnly theme={theme} setTheme={setTheme}><Users /></RequireAuth>} />
            <Route path="/digests" element={<RequireAuth adminOnly theme={theme} setTheme={setTheme}><Digests /></RequireAuth>} />
            <Route path="/dashboard/:clientId" element={<RequireAuth theme={theme} setTheme={setTheme}><Dashboard /></RequireAuth>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
