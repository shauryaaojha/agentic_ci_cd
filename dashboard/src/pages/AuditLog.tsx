import { useState, useEffect } from 'react';
import { api } from '../api';

interface AuditEntry {
  id: string;
  actionType: string;
  actor: string;
  description: string | null;
  costUsd: number | null;
  tokenCount: number | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, { emoji: string; label: string; color: string }> = {
  PR_REVIEW: { emoji: '👀', label: 'PR Review', color: 'badge-info' },
  CI_ANALYSIS: { emoji: '🔍', label: 'CI Analysis', color: 'badge-warning' },
  FIX_SUGGESTION: { emoji: '🔧', label: 'Fix Suggestion', color: 'badge-pending' },
  FIX_COMMIT: { emoji: '🤖', label: 'Auto-Fix Commit', color: 'badge-success' },
  TEST_GENERATION: { emoji: '🧪', label: 'Test Generation', color: 'badge-info' },
  SETTINGS_CHANGE: { emoji: '⚙️', label: 'Settings Change', color: 'badge-pending' },
  KEY_UPDATE: { emoji: '🔑', label: 'Key Update', color: 'badge-warning' },
  KEY_REVOKE: { emoji: '🚫', label: 'Key Revoked', color: 'badge-error' },
  COST_CAP_REACHED: { emoji: '💸', label: 'Cost Cap', color: 'badge-error' },
  AUTO_FIX_LOOP: { emoji: '🔄', label: 'Auto-Fix Loop', color: 'badge-pending' },
};

export default function AuditLog() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('');
  const limit = 25;

  useEffect(() => {
    loadLogs();
  }, [page, filter]);

  async function loadLogs() {
    setLoading(true);
    try {
      const params: any = { limit: String(limit), offset: String(page * limit) };
      if (filter) params.actionType = filter;
      const data = await api.getAuditLogs(undefined, params);
      setLogs(data.logs || []);
      setTotal(data.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1>📜 Audit Log</h1>
        <p>Complete record of all AI agent actions</p>
      </div>

      {/* Filters */}
      <div className="card" style={{ marginBottom: 24, padding: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <label className="form-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>Filter by action:</label>
          <select className="form-select" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }} style={{ maxWidth: 240 }}>
            <option value="">All actions</option>
            {Object.entries(ACTION_LABELS).map(([key, val]) => (
              <option key={key} value={key}>{val.emoji} {val.label}</option>
            ))}
          </select>
          <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 'auto' }}>
            {total} total entries
          </span>
        </div>
      </div>

      {/* Log Table */}
      <div className="card">
        {loading ? (
          <div className="loading-page" style={{ minHeight: 200 }}><div className="loading-spinner" /></div>
        ) : logs.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📜</div>
            <h3>No audit entries</h3>
            <p>AI agent actions will appear here.</p>
          </div>
        ) : (
          <>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Description</th>
                    <th>Cost</th>
                    <th>Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((entry) => {
                    const meta = ACTION_LABELS[entry.actionType] || { emoji: '📋', label: entry.actionType, color: 'badge-info' };
                    return (
                      <tr key={entry.id}>
                        <td style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {new Date(entry.createdAt).toLocaleString()}
                        </td>
                        <td>
                          <span className={`badge ${meta.color}`}>
                            {meta.emoji} {meta.label}
                          </span>
                        </td>
                        <td style={{ fontSize: 13 }}>{entry.actor}</td>
                        <td style={{ fontSize: 13, maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {entry.description || '—'}
                        </td>
                        <td style={{ fontSize: 13, fontFamily: 'var(--font-mono)' }}>
                          {entry.costUsd ? `$${entry.costUsd.toFixed(4)}` : '—'}
                        </td>
                        <td style={{ fontSize: 13, fontFamily: 'var(--font-mono)' }}>
                          {entry.tokenCount?.toLocaleString() || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setPage(Math.max(0, page - 1))} disabled={page === 0}>
                  ← Previous
                </button>
                <span style={{ padding: '6px 16px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  Page {page + 1} of {totalPages}
                </span>
                <button className="btn btn-secondary btn-sm" onClick={() => setPage(page + 1)} disabled={page >= totalPages - 1}>
                  Next →
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
