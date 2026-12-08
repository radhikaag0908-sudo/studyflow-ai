import { api } from './api.js';
import { escapeHtml, getTodayDateString, renderOriginBadge, showToast } from './utils.js';

let taskFilter = 'all';

export async function renderTrackerView(container, appActions) {
  const [tasksData, assignmentsData, dashboardData] = await Promise.all([
    api.getTasks(),
    api.getAssignments(),
    api.getDashboard()
  ]);

  const allTasks = tasksData.tasks;
  const visibleTasks =
    taskFilter === 'pending'
      ? allTasks.filter((t) => t.is_completed === 0)
      : taskFilter === 'completed'
      ? allTasks.filter((t) => t.is_completed === 1)
      : allTasks;

  const { tasks: taskStats, course_progress } = dashboardData;

  container.innerHTML = `
    <!-- Overall Completion Card -->
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Overall Task Progress</h2>
          <p class="card-subtitle">${taskStats.completed} of ${taskStats.total} tasks completed</p>
        </div>
        <span class="pill pill-primary" style="font-size: 0.9rem; padding: 0.3rem 0.75rem;">
          ${taskStats.completion_rate}% Done
        </span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width: ${taskStats.completion_rate}%"></div>
      </div>
    </section>

    <section class="grid-3-2">
      <!-- Task Checklist -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Study Task Checklist</h2>
            <p class="card-subtitle">Break assignments into small, checkable steps</p>
          </div>
          <div class="toolbar">
            <button class="btn btn-sm ${taskFilter === 'all' ? 'btn-primary' : 'btn-ghost'}" data-task-filter="all">All (${allTasks.length})</button>
            <button class="btn btn-sm ${taskFilter === 'pending' ? 'btn-primary' : 'btn-ghost'}" data-task-filter="pending">Pending (${taskStats.pending})</button>
            <button class="btn btn-sm ${taskFilter === 'completed' ? 'btn-primary' : 'btn-ghost'}" data-task-filter="completed">Completed (${taskStats.completed})</button>
          </div>
        </div>

        <!-- Quick Add Task Form -->
        <form id="task-add-form" class="form-stack" style="margin-bottom: 1.15rem; padding-bottom: 1rem; border-bottom: 1px solid var(--border);">
          <div class="form-row">
            <div class="form-group">
              <label for="task-title-input">New Task *</label>
              <input type="text" id="task-title-input" required placeholder="e.g., Read Chapter 4 & summarize key theorems" />
            </div>
            <div class="form-group">
              <label for="task-assignment-select">Link to Assignment (optional)</label>
              <select id="task-assignment-select">
                <option value="">-- General Study Task --</option>
                ${assignmentsData.assignments
                  .map(
                    (a) =>
                      `<option value="${a.id}" data-course="${escapeHtml(a.course)}">${escapeHtml(a.title)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="task-course-input">Course / Subject</label>
              <input type="text" id="task-course-input" placeholder="Auto-filled from assignment or enter subject" />
            </div>
            <div class="form-group">
              <label for="task-due-input">Target Date (optional)</label>
              <input type="date" id="task-due-input" value="${getTodayDateString()}" />
            </div>
          </div>
          <div>
            <button type="submit" class="btn btn-primary btn-sm">+ Add Task</button>
          </div>
        </form>

        <div class="item-list">
          ${
            visibleTasks.length === 0
              ? '<div class="empty-state">No tasks in this view. Add a task above to start tracking!</div>'
              : visibleTasks
                  .map(
                    (t) => `
                    <div class="list-item ${t.is_demo ? 'is-demo-item' : ''} ${t.is_completed ? 'is-completed' : ''}">
                      <label class="check-label">
                        <input type="checkbox" class="tracker-check" data-id="${t.id}" ${t.is_completed ? 'checked' : ''} />
                        <div class="item-main">
                          <div class="item-title-row">
                            <span class="item-title">${escapeHtml(t.title)}</span>
                            ${renderOriginBadge(t)}
                            ${t.assignment_title ? `<span class="pill pill-primary">${escapeHtml(t.assignment_title)}</span>` : ''}
                          </div>
                          <div class="item-meta">
                            <span>📘 ${escapeHtml(t.course || 'General Study')}</span>
                            ${t.due_date ? `<span>📅 Target: ${escapeHtml(t.due_date)}</span>` : ''}
                          </div>
                        </div>
                      </label>
                      <div class="item-actions">
                        <button class="btn btn-sm btn-outline-danger tracker-delete-btn" data-id="${t.id}">Delete</button>
                      </div>
                    </div>
                  `
                  )
                  .join('')
          }
        </div>
      </div>

      <!-- Course Breakdown -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Subject Completion Breakdown</h2>
            <p class="card-subtitle">Live completion percentage per course</p>
          </div>
        </div>
        ${
          course_progress.length === 0
            ? '<div class="empty-state">No course data yet.</div>'
            : course_progress
                .map(
                  (c) => `
                  <div class="progress-row">
                    <div class="progress-header">
                      <span>${escapeHtml(c.course)}</span>
                      <span>${c.completed_items}/${c.total_items} (${c.completion_rate}%)</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width: ${c.completion_rate}%"></div>
                    </div>
                  </div>
                `
                )
                .join('')
        }
      </div>
    </section>
  `;

  document.getElementById('task-assignment-select')?.addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    const course = opt?.dataset?.course || '';
    const courseInput = document.getElementById('task-course-input');
    if (course && courseInput) {
      courseInput.value = course;
    }
  });

  document.getElementById('task-add-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.createTask({
        title: document.getElementById('task-title-input').value,
        assignment_id: document.getElementById('task-assignment-select').value || null,
        course: document.getElementById('task-course-input').value,
        due_date: document.getElementById('task-due-input').value
      });
      showToast('Task added!', 'success');
      await appActions.refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelectorAll('[data-task-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      taskFilter = btn.dataset.taskFilter;
      renderTrackerView(container, appActions);
    });
  });

  container.querySelectorAll('.tracker-check').forEach((cb) => {
    cb.addEventListener('change', async () => {
      try {
        await api.updateTask(cb.dataset.id, { is_completed: cb.checked });
        showToast(cb.checked ? 'Task completed!' : 'Task marked pending.', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('.tracker-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.deleteTask(btn.dataset.id);
        showToast('Task deleted.', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
