export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getTodayDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateTime(value) {
  if (!value) return 'No date';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return escapeHtml(value);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatShortDate(value) {
  if (!value) return '';
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return escapeHtml(value);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function getUrgencyInfo(dueDate, status) {
  if (status === 'Completed') {
    return { label: 'Completed', className: 'pill-completed' };
  }
  const due = new Date(dueDate);
  const diffHours = (due.getTime() - Date.now()) / (1000 * 60 * 60);

  if (diffHours < 0) {
    const overdueHours = Math.max(1, Math.round(Math.abs(diffHours)));
    const label = overdueHours >= 24 ? `Overdue ${Math.round(overdueHours / 24)}d` : `Overdue ${overdueHours}h`;
    return { label, className: 'pill-overdue' };
  }
  if (diffHours <= 24) {
    return { label: `Due in ${Math.max(1, Math.round(diffHours))}h`, className: 'pill-due-today' };
  }
  if (diffHours <= 72) {
    return { label: `Due in ${Math.ceil(diffHours / 24)}d`, className: 'pill-warning' };
  }
  return { label: `Due in ${Math.ceil(diffHours / 24)}d`, className: 'pill-muted' };
}

export function renderOriginBadge(item) {
  if (item.is_demo === 1) {
    return '<span class="badge badge-demo" title="Pre-loaded sample demo entry">Sample</span>';
  }
  return '<span class="badge badge-user" title="Created by you">Personal</span>';
}

export function priorityClass(priority) {
  if (priority === 'High') return 'pill-high';
  if (priority === 'Low') return 'pill-low';
  return 'pill-medium';
}

export function statusClass(status) {
  if (status === 'Completed') return 'pill-completed';
  if (status === 'In Progress') return 'pill-in-progress';
  return 'pill-todo';
}

export function showToast(message, type = 'default') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3200);
}
