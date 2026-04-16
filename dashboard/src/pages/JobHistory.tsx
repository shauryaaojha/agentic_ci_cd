import { useState, useEffect } from 'react';
import { api } from '../api';

export default function JobHistory() {
  const [repos, setRepos] = useState<any[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [prJobs, setPrJobs] = useState<any[]>([]);
  const [ciJobs, setCiJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pr' | 'ci'>('pr');

  useEffect(() => {
    api.getRepos().then((d) => {
      setRepos(d.repos || []);
      if (d.repos?.length) setSelectedRepo(d.repos[0].id);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedRepo) return;
    setLoading(true);
    api.getJobs(selectedRepo).then((d) => {
      setPrJobs(d.prJobs || []);
      setCiJobs(d.ciJobs || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [selectedRepo]);

  const STATUS_BADGE: Record<string, string> = {
    COMPLETED: 'badge-success',
    PROCESSING: 'badge-pending',
    PENDING: 'badge-info',
    FAILED: 'badge-error',
    CANCELLED: 'badge-warning',
  };

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1>📋 Job History</h1>
        <p>Review past PR analyses and CI failure investigations</p>
      </div>

      {/* Repo Selector */}
      <div className="card" style={{ marginBottom: 24, padding: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <label className="form-label" style={{ margin: 0 }}>Repository:</label>
          <select className="form-select" value={selectedRepo} onChange={(e) => setSelectedRepo(e.target.value)} style={{ maxWidth: 300 }}>
            {repos.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
          </select>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
            <button className={`btn btn-sm ${tab === 'pr' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('pr')}>
              PR Reviews ({prJobs.length})
            </button>
            <button className={`btn btn-sm ${tab === 'ci' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('ci')}>
              CI Analyses ({ciJobs.length})
            </button>
          </div>
        </div>
      </div>

      {/* Jobs */}
      <div className="card">
        {loading ? (
          <div className="loading-page" style={{ minHeight: 200 }}><div className="loading-spinner" /></div>
        ) : tab === 'pr' ? (
          prJobs.length === 0 ? (
            <div className="empty-state"><div className="icon">👀</div><h3>No PR review jobs yet</h3></div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>PR</th>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Findings</th>
                    <th>Provider</th>
                    <th>Tokens</th>
                    <th>Cost</th>
                    <th>Duration</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {prJobs.map((job) => (
                    <tr key={job.id}>
                      <td style={{ fontWeight: 600 }}>#{job.prNumber}</td>
                      <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{job.prTitle || '—'}</td>
                      <td><span className={`badge ${STATUS_BADGE[job.status] || 'badge-info'}`}>{job.status}</span></td>
                      <td>{job.reviewComments?.length || 0}</td>
                      <td style={{ fontSize: 13 }}>{job.provider || '—'}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{job.tokenCount?.toLocaleString() || '—'}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{job.costUsd ? `$${job.costUsd.toFixed(4)}` : '—'}</td>
                      <td style={{ fontSize: 13 }}>
                        {job.startedAt && job.completedAt
                          ? `${((new Date(job.completedAt).getTime() - new Date(job.startedAt).getTime()) / 1000).toFixed(1)}s`
                          : '—'}
                      </td>
                      <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {new Date(job.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          ciJobs.length === 0 ? (
            <div className="empty-state"><div className="icon">🔍</div><h3>No CI analysis jobs yet</h3></div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Workflow</th>
                    <th>PR</th>
                    <th>Status</th>
                    <th>Category</th>
                    <th>Root Cause</th>
                    <th>Cost</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {ciJobs.map((job) => (
                    <tr key={job.id}>
                      <td style={{ fontWeight: 600 }}>{job.workflowName || '—'}</td>
                      <td>{job.prNumber ? `#${job.prNumber}` : '—'}</td>
                      <td><span className={`badge ${STATUS_BADGE[job.status] || 'badge-info'}`}>{job.status}</span></td>
                      <td>{job.failureCategory ? <span className="badge badge-warning">{job.failureCategory}</span> : '—'}</td>
                      <td style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 13 }}>
                        {job.rootCause || '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{job.costUsd ? `$${job.costUsd.toFixed(4)}` : '—'}</td>
                      <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{new Date(job.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
}
