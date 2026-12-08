import { api } from './api.js';
import {
  escapeHtml,
  formatDateTime,
  getUrgencyInfo,
  priorityClass,
  renderOriginBadge,
  showToast,
  statusClass
} from './utils.js';

const filterState = {
  status: 'All',
  priority: 'All',
  sort: 'due_date',
  search: ''
};

function renderAssignmentItems(assignments, appActions) {
  const term = filterState.search.trim().toLowerCase();
  const filtered = term
    ? assignments.filter(
        (a) =>
          a.title.toLowerCase().includes(term) ||
          a.course.toLowerCase().includes(term) ||
          (a.notes || '').toLowerCase().includes(term)
      )
    : assignments;

  const titleEl = document.getElementById('assign-count-title');
  if (titleEl) titleEl.textContent = `All Assignments (${filtered.length})`;

  const listWrap = document.getElementById('assign-list-wrap');
  if (!listWrap) return;

  if (filtered.length === 0) {
    listWrap.innerHTML =
      '<div class="empty-state">No assignments match your filters. Click "+ Add Assignment" to create one.</div>';
    return;
  }

  listWrap.innerHTML = filtered
    .map((a) => {
      const urgency = getUrgencyInfo(a.due_date, a.status);
      const subtaskText = a.task_total > 0 ? `${a.task_done}/${a.task_total} subtasks` : 'No subtasks';
      return `
        <article class="list-item ${a.is_demo ? 'is-demo-item' : ''} ${a.status === 'Completed' ? 'is-completed' : ''}">
          <div class="item-main">
            <div class="item-title-row">
              <span class="item-title">${escapeHtml(a.title)}</span>
              ${renderOriginBadge(a)}
              <span class="pill ${statusClass(a.status)}">${escapeHtml(a.status)}</span>
              <span class="pill ${priorityClass(a.priority)}">${escapeHtml(a.priority)}</span>
              <span class="pill ${urgency.className}">${escapeHtml(urgency.label)}</span>
            </div>
            <div class="item-meta">
              <span>📘 ${escapeHtml(a.course)}</span>
              <span>🕒 Due ${formatDateTime(a.due_date)}</span>
              <span>⏱ ${a.estimated_hours}h est.</span>
              <span>✅ ${subtaskText}</span>
            </div>
            ${a.notes ? `<p class="item-notes">${escapeHtml(a.notes)}</p>` : ''}
          </div>
          <div class="item-actions">
            <select class="inline-select assign-status-select" data-id="${a.id}" aria-label="Change status">
              <option value="To Do" ${a.status === 'To Do' ? 'selected' : ''}>To Do</option>
              <option value="In Progress" ${a.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
              <option value="Completed" ${a.status === 'Completed' ? 'selected' : ''}>Completed</option>
            </select>
            <button class="btn btn-sm btn-ghost assign-edit-btn" data-id="${a.id}">Edit</button>
            <button class="btn btn-sm btn-outline-danger assign-delete-btn" data-id="${a.id}">Delete</button>
          </div>
        </article>
      `;
    })
    .join('');

  listWrap.querySelectorAll('.assign-status-select').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await api.updateAssignment(sel.dataset.id, { status: sel.value });
        showToast(`Status updated to "${sel.value}".`, 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  listWrap.querySelectorAll('.assign-edit-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = assignments.find((a) => String(a.id) === btn.dataset.id);
      if (target) appActions.openAssignmentModal(target);
    });
  });

  listWrap.querySelectorAll('.assign-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.deleteAssignment(btn.dataset.id);
        showToast('Assignment deleted.', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

export async function renderAssignmentsView(container, appActions) {
  const { assignments } = await api.getAssignments({
    status: filterState.status,
    priority: filterState.priority,
    sort: filterState.sort
  });

  container.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title" id="assign-count-title">All Assignments (${assignments.length})</h2>
          <p class="card-subtitle">Manage coursework, priorities, deadlines, and completion status</p>
        </div>
        <button class="btn btn-primary btn-sm" id="assign-add-btn">+ Add Assignment</button>
      </div>

      <div class="toolbar" style="margin-bottom: 1rem;">
        <input
          type="text"
          id="assign-search"
          placeholder="Search title, course, or notes..."
          value="${escapeHtml(filterState.search)}"
          style="max-width: 260px;"
        />
        <select id="assign-filter-status" class="inline-select">
          <option value="All" ${filterState.status === 'All' ? 'selected' : ''}>All Statuses</option>
          <option value="To Do" ${filterState.status === 'To Do' ? 'selected' : ''}>To Do</option>
          <option value="In Progress" ${filterState.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
          <option value="Completed" ${filterState.status === 'Completed' ? 'selected' : ''}>Completed</option>
        </select>
        <select id="assign-filter-priority" class="inline-select">
          <option value="All" ${filterState.priority === 'All' ? 'selected' : ''}>All Priorities</option>
          <option value="High" ${filterState.priority === 'High' ? 'selected' : ''}>High Priority</option>
          <option value="Medium" ${filterState.priority === 'Medium' ? 'selected' : ''}>Medium Priority</option>
          <option value="Low" ${filterState.priority === 'Low' ? 'selected' : ''}>Low Priority</option>
        </select>
        <select id="assign-sort" class="inline-select">
          <option value="due_date" ${filterState.sort === 'due_date' ? 'selected' : ''}>Sort: Closest Due Date</option>
          <option value="priority" ${filterState.sort === 'priority' ? 'selected' : ''}>Sort: Highest Priority</option>
          <option value="newest" ${filterState.sort === 'newest' ? 'selected' : ''}>Sort: Recently Added</option>
        </select>
      </div>

      <div id="assign-list-wrap" class="item-list"></div>
    </section>
  `;

  renderAssignmentItems(assignments, appActions);

  document.getElementById('assign-add-btn')?.addEventListener('click', () => appActions.openAssignmentModal());

  document.getElementById('assign-search')?.addEventListener('input', (e) => {
    filterState.search = e.target.value;
    renderAssignmentItems(assignments, appActions);
  });

  document.getElementById('assign-filter-status')?.addEventListener('change', (e) => {
    filterState.status = e.target.value;
    renderAssignmentsView(container, appActions);
  });

  document.getElementById('assign-filter-priority')?.addEventListener('change', (e) => {
    filterState.priority = e.target.value;
    renderAssignmentsView(container, appActions);
  });

  document.getElementById('assign-sort')?.addEventListener('change', (e) => {
    filterState.sort = e.target.value;
    renderAssignmentsView(container, appActions);
  });
}
