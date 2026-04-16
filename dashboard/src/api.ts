const API_BASE = '/api';

async function request(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${localStorage.getItem('api_token') || 'dev-token'}`,
      ...options.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(error.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export const api = {
  // Health
  health: () => request('/health'),

  // Repos & Settings
  getRepos: () => request('/settings/repos'),
  getRepo: (id: string) => request(`/settings/repos/${id}`),
  updateSettings: (id: string, data: any) => request(`/settings/repos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  getJobs: (id: string, type?: string) => request(`/settings/repos/${id}/jobs?type=${type || ''}`),

  // API Keys
  getKeys: () => request('/keys'),
  addKey: (providerId: string, apiKey: string) => request('/keys', { method: 'POST', body: JSON.stringify({ providerId, apiKey }) }),
  deleteKey: (id: string) => request(`/keys/${id}`, { method: 'DELETE' }),
  getProviders: () => request('/keys/providers'),

  // Audit
  getAuditLogs: (repoId?: string, params?: any) => {
    const query = new URLSearchParams(params).toString();
    return request(`/audit/${repoId || ''}?${query}`);
  },

  // Analytics
  getCostAnalytics: (repoId: string, days?: number) => request(`/analytics/cost/${repoId}?days=${days || 30}`),
  getLearningStats: (repoId: string) => request(`/analytics/learning/${repoId}`),
  submitFeedback: (data: any) => request('/analytics/feedback', { method: 'POST', body: JSON.stringify(data) }),
};
