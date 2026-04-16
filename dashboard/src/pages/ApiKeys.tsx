import { useState, useEffect } from 'react';
import { api } from '../api';

interface KeyEntry {
  id: string;
  provider: string;
  providerId: string;
  keyPrefix: string;
  maskedKey: string;
  lastUsedAt: string | null;
  createdAt: string;
}

interface Provider {
  id: string;
  name: string;
  displayName: string;
  models: any;
}

export default function ApiKeys() {
  const [keys, setKeys] = useState<KeyEntry[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [newKey, setNewKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [keysData, providersData] = await Promise.all([
        api.getKeys().catch(() => ({ keys: [] })),
        api.getProviders().catch(() => ({ providers: [] })),
      ]);
      setKeys(keysData.keys || []);
      setProviders(providersData.providers || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function addKey() {
    if (!selectedProvider || !newKey) return;
    try {
      await api.addKey(selectedProvider, newKey);
      setMessage('API key stored securely');
      setNewKey('');
      setShowAdd(false);
      await loadData();
      setTimeout(() => setMessage(''), 3000);
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    }
  }

  async function revokeKey(id: string) {
    if (!confirm('Revoke this API key? This will stop all requests using this key.')) return;
    try {
      await api.deleteKey(id);
      setMessage('Key revoked successfully');
      await loadData();
      setTimeout(() => setMessage(''), 3000);
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    }
  }

  if (loading) {
    return <div className="loading-page"><div className="loading-spinner" /></div>;
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1>🔑 API Keys</h1>
        <p>Manage your LLM provider API keys (BYOK)</p>
      </div>

      {message && (
        <div className="card" style={{
          marginBottom: 24, padding: '12px 20px',
          background: message.includes('Error') ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
          borderColor: message.includes('Error') ? 'rgba(239, 68, 68, 0.3)' : 'rgba(34, 197, 94, 0.3)',
        }}>
          {message}
        </div>
      )}

      {/* Info Banner */}
      <div className="card card-glass" style={{ marginBottom: 24, padding: 20, borderLeft: '3px solid var(--accent-primary)' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>🔒 Your keys are encrypted</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          API keys are encrypted with AES-256-GCM at rest. They are never logged, displayed in full, or included in error messages.
          You control your own costs — we never store or proxy your usage.
        </div>
      </div>

      {/* Keys List */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Active Keys</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(!showAdd)}>
            {showAdd ? 'Cancel' : '+ Add Key'}
          </button>
        </div>

        {/* Add Key Form */}
        {showAdd && (
          <div style={{
            padding: 20, marginBottom: 20,
            background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-primary)',
          }}>
            <div className="form-group">
              <label className="form-label">Provider</label>
              <select
                className="form-select"
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
              >
                <option value="">Select a provider...</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.displayName}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">API Key</label>
              <input
                type="password"
                className="form-input form-input-masked"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="sk-..."
              />
            </div>
            <button className="btn btn-primary" onClick={addKey} disabled={!selectedProvider || !newKey}>
              🔐 Encrypt & Store
            </button>
          </div>
        )}

        {keys.length === 0 ? (
          <div className="empty-state">
            <div className="icon">🔑</div>
            <h3>No API keys configured</h3>
            <p>Add your OpenAI or Anthropic API key to enable AI analysis.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Key</th>
                  <th>Last Used</th>
                  <th>Added</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key.id}>
                    <td>
                      <span style={{ fontWeight: 600 }}>{key.provider}</span>
                    </td>
                    <td>
                      <code className="form-input-masked" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                        {key.maskedKey}
                      </code>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                      {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : 'Never'}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                      {new Date(key.createdAt).toLocaleDateString()}
                    </td>
                    <td>
                      <button className="btn btn-danger btn-sm" onClick={() => revokeKey(key.id)}>
                        Revoke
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
