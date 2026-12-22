const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: options.body instanceof FormData ? undefined : { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      msg = err.detail || msg;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => request('/api/health'),
  getState: () => request('/api/state'),
  getDashboard: () => request('/api/dashboard'),
  listDatasets: () => request('/api/datasets'),
  uploadDataset: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('/api/datasets/upload', { method: 'POST', body: fd });
  },
  generateDataset: (payload) =>
    request('/api/datasets/generate', { method: 'POST', body: JSON.stringify(payload) }),
  activateDataset: (id) =>
    request(`/api/datasets/${id}/activate`, { method: 'POST' }),
  deleteDataset: (id) =>
    request(`/api/datasets/${id}`, { method: 'DELETE' }),
  getDiagnostics: (id) => request(`/api/datasets/${id}/diagnostics`),
  getTable: (id, params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/api/datasets/${id}/table?${qs}`);
  },
  preprocess: (payload) =>
    request('/api/preprocess', { method: 'POST', body: JSON.stringify(payload) }),
  runKMeans: (payload) =>
    request('/api/cluster/kmeans', { method: 'POST', body: JSON.stringify(payload) }),
  runHierarchical: (payload) =>
    request('/api/cluster/hierarchical', { method: 'POST', body: JSON.stringify(payload) }),
  compare: (payload) =>
    request('/api/cluster/compare', { method: 'POST', body: JSON.stringify(payload) }),
  getInsights: (algorithm = 'kmeans') =>
    request(`/api/insights?algorithm=${encodeURIComponent(algorithm)}`),
  predict: (payload) =>
    request('/api/predict', { method: 'POST', body: JSON.stringify(payload) }),
  listCharts: () => request('/api/charts'),
  getRuns: (limit = 50) => request(`/api/runs?limit=${limit}`),
  deleteRun: (id) => request(`/api/runs/${id}`, { method: 'DELETE' }),
  chartUrl: (name, cacheBust = Date.now()) => `${API_BASE}/api/charts/${encodeURIComponent(name)}?t=${cacheBust}`,
  exportUrl: (type) => `${API_BASE}/api/export/${type}`,
};
