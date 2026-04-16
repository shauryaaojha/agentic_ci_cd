import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import RepoSettings from './pages/RepoSettings';
import ApiKeys from './pages/ApiKeys';
import AuditLog from './pages/AuditLog';
import JobHistory from './pages/JobHistory';
import CostIntelligence from './pages/CostIntelligence';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/Login';
import AuthCallback from './pages/AuthCallback';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  
  if (loading) return <div className="h-screen bg-gray-950 flex justify-center items-center"><div className="animate-spin rounded-full h-8 w-8 border-t-2 border-indigo-500"></div></div>;
  if (!user) return <Navigate to="/login" />;
  
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/repos/:repoId" element={<RepoSettings />} />
            <Route path="/keys" element={<ApiKeys />} />
            <Route path="/audit" element={<AuditLog />} />
            <Route path="/jobs" element={<JobHistory />} />
            <Route path="/costs" element={<CostIntelligence />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
