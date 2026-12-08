/**
 * Lightweight API wrapper around Express REST endpoints.
 */
async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data;
}

export const api = {
  getDashboard: () => request('/api/dashboard'),
  getReminders: () => request('/api/reminders'),
  clearDemoData: () => request('/api/demo/clear', { method: 'POST' }),
  restoreDemoData: () => request('/api/demo/restore', { method: 'POST' }),

  getAssignments: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/api/assignments${query ? `?${query}` : ''}`);
  },
  createAssignment: (payload) =>
    request('/api/assignments', { method: 'POST', body: JSON.stringify(payload) }),
  updateAssignment: (id, payload) =>
    request(`/api/assignments/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAssignment: (id) => request(`/api/assignments/${id}`, { method: 'DELETE' }),

  getTasks: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/api/tasks${query ? `?${query}` : ''}`);
  },
  createTask: (payload) =>
    request('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' }),

  getPlanner: (date) => request(`/api/planner${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  createStudyBlock: (payload) =>
    request('/api/planner', { method: 'POST', body: JSON.stringify(payload) }),
  updateStudyBlock: (id, payload) =>
    request(`/api/planner/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteStudyBlock: (id) => request(`/api/planner/${id}`, { method: 'DELETE' }),

  getAiStatus: () => request('/api/ai/status'),
  getAiSuggestions: (prompt = '') =>
    request('/api/ai/suggestions', { method: 'POST', body: JSON.stringify({ prompt }) })
};
