import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';

export default function RepoSettings() {
  const { repoId } = useParams<{ repoId: string }>();
  const [repo, setRepo] = useState<any>(null);
  const [settings, setSettings] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [learning, setLearning] = useState<any>(null);

  useEffect(() => {
    loadRepo();
  }, [repoId]);

  async function loadRepo() {
    if (!repoId) return;
    try {
      const data = await api.getRepo(repoId);
      setRepo(data.repo);
      setSettings(data.repo.settings || {});
      const stats = await api.getLearningStats(repoId).catch(() => ({ stats: null }));
      setLearning(stats.stats);
    } catch (e) {
      console.error(e);
    }
  }

  async function saveSettings() {
    if (!repoId) return;
    setSaving(true);
    try {
      await api.updateSettings(repoId, settings);
      setMessage('Settings saved successfully!');
      setTimeout(() => setMessage(''), 3000);
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  function updateSetting(key: string, value: any) {
    setSettings((prev: any) => ({ ...prev, [key]: value }));
  }

  if (!repo) {
    return <div className="loading-page"><div className="loading-spinner" /></div>;
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1>⚙️ {repo.fullName}</h1>
        <p>Configure AI behavior for this repository</p>
      </div>

      {message && (
        <div className={`card ${message.includes('Error') ? '' : ''}`} style={{
          marginBottom: 24,
          padding: '12px 20px',
          background: message.includes('Error') ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
          borderColor: message.includes('Error') ? 'rgba(239, 68, 68, 0.3)' : 'rgba(34, 197, 94, 0.3)',
        }}>
          {message}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {/* Feature Toggles */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 20 }}>🔧 Features</h2>

          {[
            { key: 'prReviewEnabled', label: 'PR Review', desc: 'Analyze pull requests and post inline comments' },
            { key: 'ciAnalysisEnabled', label: 'CI Failure Analysis', desc: 'Explain CI failures with root cause analysis' },
            { key: 'fixSuggestionsEnabled', label: 'Fix Suggestions', desc: 'Generate code patches for failures' },
            { key: 'testGenerationEnabled', label: 'Test Generation', desc: 'Suggest test skeletons for new code' },
            { key: 'autoFixEnabled', label: 'Auto-Fix (Beta)', desc: 'Automatically commit fixes for lint/type errors' },
          ].map((feature) => (
            <div key={feature.key} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '12px 0', borderBottom: '1px solid var(--border-primary)',
            }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{feature.label}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{feature.desc}</div>
              </div>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={settings[feature.key] ?? false}
                  onChange={(e) => updateSetting(feature.key, e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          ))}
        </div>

        {/* Review Configuration */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 20 }}>📝 Review Configuration</h2>

          <div className="form-group">
            <label className="form-label">Review Intensity</label>
            <select
              className="form-select"
              value={settings.reviewIntensity || 'STANDARD'}
              onChange={(e) => updateSetting('reviewIntensity', e.target.value)}
            >
              <option value="MINIMAL">Minimal — Only critical issues</option>
              <option value="STANDARD">Standard — Balanced review</option>
              <option value="THOROUGH">Thorough — Deep analysis</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Comment Style</label>
            <select
              className="form-select"
              value={settings.commentStyle || 'MIXED'}
              onChange={(e) => updateSetting('commentStyle', e.target.value)}
            >
              <option value="INLINE_ONLY">Inline Only</option>
              <option value="SUMMARY_FIRST">Summary First</option>
              <option value="MIXED">Mixed (Summary + Inline)</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Max Comments per PR</label>
            <input
              type="number"
              className="form-input"
              value={settings.maxCommentsPerPr || 15}
              onChange={(e) => updateSetting('maxCommentsPerPr', parseInt(e.target.value))}
              min={1}
              max={100}
            />
          </div>

          <div className="form-group" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label className="form-label" style={{ margin: 0 }}>Post "No issues found" comment</label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.postEmptyReview ?? true}
                onChange={(e) => updateSetting('postEmptyReview', e.target.checked)}
              />
              <span className="toggle-slider" />
            </label>
          </div>
        </div>

        {/* Model & Cost Configuration */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 20 }}>🧠 Model & Cost</h2>

          <div className="form-group">
            <label className="form-label">Preferred Provider</label>
            <select
              className="form-select"
              value={settings.preferredProvider || ''}
              onChange={(e) => updateSetting('preferredProvider', e.target.value || null)}
            >
              <option value="">Auto (best available)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI (GPT-4o)</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Fallback Provider</label>
            <select
              className="form-select"
              value={settings.fallbackProvider || ''}
              onChange={(e) => updateSetting('fallbackProvider', e.target.value || null)}
            >
              <option value="">None</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI (GPT-4o)</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Max Cost per Task ($)</label>
            <input
              type="number"
              className="form-input"
              value={settings.maxCostPerTask || 2.0}
              onChange={(e) => updateSetting('maxCostPerTask', parseFloat(e.target.value))}
              min={0.01}
              max={100}
              step={0.1}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Monthly Cost Cap ($)</label>
            <input
              type="number"
              className="form-input"
              value={settings.maxCostPerMonth || 50.0}
              onChange={(e) => updateSetting('maxCostPerMonth', parseFloat(e.target.value))}
              min={1}
              max={10000}
              step={1}
            />
          </div>
        </div>

        {/* Learning System Status */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 20 }}>🧠 Learning System</h2>

          {learning ? (
            <div>
              <div className="stats-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 16 }}>
                <div className="stat-card" style={{ padding: 16 }}>
                  <div className="stat-label">Total Feedback</div>
                  <div className="stat-value" style={{ fontSize: 24 }}>{learning.totalFeedback}</div>
                </div>
                <div className="stat-card" style={{ padding: 16 }}>
                  <div className="stat-label">Acceptance Rate</div>
                  <div className="stat-value" style={{ fontSize: 24 }}>{learning.acceptanceRate}%</div>
                </div>
              </div>

              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                {learning.isAdapted
                  ? '✅ AI has adapted to this repo\'s patterns'
                  : `⏳ Need ${10 - learning.totalFeedback} more feedback items to adapt`}
              </div>

              {learning.patterns?.length > 0 && (
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Learned Patterns:</div>
                  {learning.patterns.map((p: any, i: number) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--border-primary)' }}>
                      <span>{p.category}</span>
                      <span style={{ color: p.strength > 0.5 ? 'var(--status-success)' : 'var(--status-warning)' }}>
                        {(p.strength * 100).toFixed(0)}% useful ({p.occurrences} samples)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state" style={{ padding: 24 }}>
              <div className="icon">🧠</div>
              <h3>No learning data yet</h3>
              <p>Accept or dismiss AI review comments to train the learning system.</p>
            </div>
          )}
        </div>
      </div>

      {/* Save Button */}
      <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
        <button className="btn btn-primary" onClick={saveSettings} disabled={saving}>
          {saving ? 'Saving...' : '💾 Save Settings'}
        </button>
        <button className="btn btn-secondary" onClick={loadRepo}>Reset</button>
      </div>
    </div>
  );
}
