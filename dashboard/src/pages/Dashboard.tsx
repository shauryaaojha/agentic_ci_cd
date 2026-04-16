import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

interface Repo {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  language: string | null;
  enabled: boolean;
  _count: { pullRequestJobs: number; ciJobs: number };
  settings: any;
  installation: any;
}

export default function Dashboard() {
  const [repos, setRepos] = useState<Repo[]>([]);
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [repoData, healthData] = await Promise.all([
        api.getRepos().catch(() => ({ repos: [] })),
        api.health().catch(() => null),
      ]);
      setRepos(repoData.repos || []);
      setHealth(healthData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const totalPRJobs = repos.reduce((sum, r) => sum + (r._count?.pullRequestJobs || 0), 0);
  const totalCIJobs = repos.reduce((sum, r) => sum + (r._count?.ciJobs || 0), 0);
  const activeRepos = repos.filter((r) => r.enabled).length;

  if (loading) {
    return <div className="loading-page"><div className="loading-spinner" /></div>;
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1>Dashboard</h1>
        <p>Overview of your AI CI/CD Agent activity</p>
      </div>

      {/* Stats */}
      <div className="stats-grid stagger-children">
        <div className="stat-card">
          <div className="stat-label">Connected Repos</div>
          <div className="stat-value">{activeRepos}</div>
          <div className="stat-change positive">{repos.length} total</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">PR Reviews</div>
          <div className="stat-value">{totalPRJobs}</div>
          <div className="stat-change positive">All time</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">CI Analyses</div>
          <div className="stat-value">{totalCIJobs}</div>
          <div className="stat-change positive">All time</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">System Status</div>
          <div className="stat-value" style={{ fontSize: 24 }}>
            {health?.status === 'healthy' ? '✅' : '⚠️'} {health?.status || 'Unknown'}
          </div>
          <div className="stat-change">
            {health?.checks?.database?.status === 'ok' ? '🟢' : '🔴'} DB{' '}
            {health?.checks?.redis?.status === 'ok' ? '🟢' : '🔴'} Redis
          </div>
        </div>
      </div>

      {/* Repositories */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Repositories</h2>
          <span className="badge badge-info">{repos.length} connected</span>
        </div>

        {repos.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📦</div>
            <h3>No repositories connected</h3>
            <p>Install the GitHub App on your repositories to get started.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Repository</th>
                  <th>Language</th>
                  <th>Status</th>
                  <th>PR Reviews</th>
                  <th>CI Analyses</th>
                  <th>Review Mode</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {repos.map((repo) => (
                  <tr key={repo.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/repos/${repo.id}`)}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{repo.fullName}</div>
                    </td>
                    <td>
                      <span className="badge badge-info">{repo.language || 'N/A'}</span>
                    </td>
                    <td>
                      <span className={`badge ${repo.enabled ? 'badge-success' : 'badge-warning'}`}>
                        {repo.enabled ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td>{repo._count?.pullRequestJobs || 0}</td>
                    <td>{repo._count?.ciJobs || 0}</td>
                    <td>
                      <span className="badge badge-pending">
                        {repo.settings?.reviewIntensity || 'STANDARD'}
                      </span>
                    </td>
                    <td>
                      <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); navigate(`/repos/${repo.id}`); }}>
                        Configure
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
