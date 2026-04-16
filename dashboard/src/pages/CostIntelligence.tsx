import { useState, useEffect } from 'react';
import { api } from '../api';

export default function CostIntelligence() {
  const [repos, setRepos] = useState<any[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [analytics, setAnalytics] = useState<any>(null);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getRepos().then((d) => {
      setRepos(d.repos || []);
      if (d.repos?.length) setSelectedRepo(d.repos[0].id);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedRepo) return;
    setLoading(true);
    api.getCostAnalytics(selectedRepo, days).then((d) => {
      setAnalytics(d.analytics);
      setRecommendations(d.recommendations || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [selectedRepo, days]);

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1>💰 Cost Intelligence</h1>
        <p>Track, optimize, and control your AI spending</p>
      </div>

      {/* Controls */}
      <div className="card" style={{ marginBottom: 24, padding: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <label className="form-label" style={{ margin: 0 }}>Repository:</label>
          <select className="form-select" value={selectedRepo} onChange={(e) => setSelectedRepo(e.target.value)} style={{ maxWidth: 300 }}>
            {repos.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
          </select>
          <label className="form-label" style={{ margin: 0, marginLeft: 16 }}>Period:</label>
          <select className="form-select" value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ maxWidth: 140 }}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="loading-page"><div className="loading-spinner" /></div>
      ) : !analytics ? (
        <div className="card"><div className="empty-state"><div className="icon">💰</div><h3>No cost data yet</h3></div></div>
      ) : (
        <>
          {/* Stats */}
          <div className="stats-grid stagger-children">
            <div className="stat-card">
              <div className="stat-label">Total Cost</div>
              <div className="stat-value">${analytics.totalCost.toFixed(2)}</div>
              <div className="stat-change">{days}-day period</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Total Tokens</div>
              <div className="stat-value">{(analytics.totalTokens / 1000).toFixed(1)}K</div>
              <div className="stat-change">{analytics.totalJobs} jobs</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Avg Cost/Job</div>
              <div className="stat-value">${analytics.averageCostPerJob.toFixed(3)}</div>
              <div className="stat-change">Per analysis</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Daily Average</div>
              <div className="stat-value">
                ${(analytics.totalCost / days).toFixed(2)}
              </div>
              <div className="stat-change">Per day</div>
            </div>
          </div>

          {/* Recommendations */}
          {recommendations.length > 0 && (
            <div className="card" style={{ marginBottom: 24, borderLeft: '3px solid var(--status-warning)' }}>
              <h2 className="card-title" style={{ marginBottom: 12 }}>💡 Optimization Recommendations</h2>
              {recommendations.map((rec, i) => (
                <div key={i} style={{ padding: '8px 0', fontSize: 14, borderBottom: i < recommendations.length - 1 ? '1px solid var(--border-primary)' : 'none' }}>
                  ⚡ {rec}
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            {/* By Provider */}
            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 16 }}>📊 Cost by Provider</h2>
              {Object.entries(analytics.byProvider || {}).map(([provider, data]: [string, any]) => (
                <div key={provider} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-primary)' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{provider}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{data.count} jobs</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>${data.cost.toFixed(4)}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{(data.tokens / 1000).toFixed(1)}K tokens</div>
                  </div>
                </div>
              ))}
            </div>

            {/* By Task Type */}
            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 16 }}>📊 Cost by Task</h2>
              {Object.entries(analytics.byTask || {}).map(([task, data]: [string, any]) => (
                <div key={task} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-primary)' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{task}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{data.count} jobs</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>${data.cost.toFixed(4)}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{(data.tokens / 1000).toFixed(1)}K tokens</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Daily Spending */}
            <div className="card" style={{ gridColumn: 'span 2' }}>
              <h2 className="card-title" style={{ marginBottom: 16 }}>📈 Daily Spending</h2>
              <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 120, padding: '0 8px' }}>
                {Object.entries(analytics.daily || {}).slice(-30).map(([day, cost]: [string, any]) => {
                  const maxCost = Math.max(...Object.values(analytics.daily || {}).map(Number));
                  const height = maxCost > 0 ? (cost / maxCost) * 100 : 0;
                  return (
                    <div key={day} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <div
                        style={{
                          width: '100%', maxWidth: 16,
                          height: `${Math.max(height, 2)}%`,
                          background: 'var(--accent-gradient)',
                          borderRadius: '3px 3px 0 0',
                          transition: 'height 0.3s ease',
                        }}
                        title={`${day}: $${Number(cost).toFixed(4)}`}
                      />
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{Object.keys(analytics.daily || {}).slice(-30)[0] || ''}</span>
                <span>Today</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
