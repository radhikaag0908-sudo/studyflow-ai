import { api } from './api.js';
import {
  escapeHtml,
  formatDateTime,
  getUrgencyInfo,
  priorityClass,
  renderOriginBadge,
  showToast
} from './utils.js';

export async function renderDashboardView(container, appActions) {
  const [dashboard, aiPreview] = await Promise.all([
    api.getDashboard(),
    api.getAiSuggestions('')
  ]);

  const { assignments, tasks, today_study, upcoming_deadlines, course_progress, weekly_activity } = dashboard;
  const maxMinutes = Math.max(60, ...weekly_activity.map((d) => d.planned_minutes), ...weekly_activity.map((d) => d.completed_minutes));
  const pendingCount = assignments.todo + assignments.in_progress;

  container.innerHTML = `
    <!-- AI Daily Focus Banner -->
    <section class="ai-banner">
      <div class="ai-banner-text">
        <h3>✨ AI Daily Study Focus (${escapeHtml(aiPreview.engine_label)})</h3>
        <p>${escapeHtml(aiPreview.headline)}</p>
      </div>
      <button class="btn btn-primary btn-sm" id="dash-open-ai-btn">Open AI Study Advisor</button>
    </section>

    <!-- Live Summary Cards -->
    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Pending Assignments</div>
        <div class="stat-value">${pendingCount}</div>
        <div class="stat-meta">${assignments.completed} of ${assignments.total} completed (${assignments.completion_rate}%)</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Urgent Deadlines</div>
        <div class="stat-value" style="color: ${assignments.overdue > 0 ? 'var(--danger)' : 'var(--text)'}">
          ${assignments.overdue + assignments.due_within_48h}
        </div>
        <div class="stat-meta">${assignments.overdue} overdue • ${assignments.due_within_48h} due within 48h</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Today's Study Plan</div>
        <div class="stat-value">${today_study.completed_minutes}m / ${today_study.planned_minutes}m</div>
        <div class="stat-meta">${today_study.completed_blocks} of ${today_study.total_blocks} study blocks done</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Task Completion</div>
        <div class="stat-value">${tasks.completion_rate}%</div>
        <div class="stat-meta">${tasks.completed} completed • ${tasks.pending} remaining</div>
      </div>
    </section>

    <!-- Main Two-Column Row -->
    <section class="grid-3-2">
      <!-- Upcoming Deadlines -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Upcoming Deadlines</h2>
            <p class="card-subtitle">Active assignments ordered by due date</p>
          </div>
          <button class="btn btn-sm btn-ghost" id="dash-view-assignments-btn">Manage All</button>
        </div>
        <div class="item-list">
          ${
            upcoming_deadlines.length === 0
              ? '<div class="empty-state">No active deadlines. Click "+ New Assignment" to add one.</div>'
              : upcoming_deadlines
                  .map((a) => {
                    const urgency = getUrgencyInfo(a.due_date, a.status);
                    return `
                      <div class="list-item ${a.is_demo ? 'is-demo-item' : ''}">
                        <div class="item-main">
                          <div class="item-title-row">
                            <span class="item-title">${escapeHtml(a.title)}</span>
                            ${renderOriginBadge(a)}
                            <span class="pill ${urgency.className}">${escapeHtml(urgency.label)}</span>
                            <span class="pill ${priorityClass(a.priority)}">${escapeHtml(a.priority)}</span>
                          </div>
                          <div class="item-meta">
                            <span>📘 ${escapeHtml(a.course)}</span>
                            <span>🕒 ${formatDateTime(a.due_date)}</span>
                            <span>⏱ ${a.estimated_hours}h est.</span>
                          </div>
                        </div>
                        <div class="item-actions">
                          <button class="btn btn-sm btn-secondary dash-complete-assignment" data-id="${a.id}">Mark Done</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>

      <!-- Today's Study Blocks -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Today's Study Schedule</h2>
            <p class="card-subtitle">${today_study.date}</p>
          </div>
          <button class="btn btn-sm btn-ghost" id="dash-open-planner-btn">Open Planner</button>
        </div>
        <div class="item-list">
          ${
            today_study.blocks.length === 0
              ? '<div class="empty-state">No study blocks planned for today yet.</div>'
              : today_study.blocks
                  .map(
                    (b) => `
                    <div class="list-item ${b.is_demo ? 'is-demo-item' : ''} ${b.is_completed ? 'is-completed' : ''}">
                      <label class="check-label">
                        <input type="checkbox" class="dash-toggle-block" data-id="${b.id}" ${b.is_completed ? 'checked' : ''} />
                        <div class="item-main">
                          <div class="item-title-row">
                            <span class="item-title">${escapeHtml(b.title)}</span>
                            ${renderOriginBadge(b)}
                          </div>
                          <div class="item-meta">
                            <span>🕒 ${escapeHtml(b.start_time)} (${b.duration_minutes}m)</span>
                            <span>📘 ${escapeHtml(b.course)}</span>
                          </div>
                        </div>
                      </label>
                    </div>
                  `
                  )
                  .join('')
          }
        </div>
      </div>
    </section>

    <!-- Bottom Analytics Row -->
    <section class="grid-2">
      <!-- Course Completion Progress -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Progress by Course</h2>
            <p class="card-subtitle">Combined assignments &amp; tasks completed</p>
          </div>
          <button class="btn btn-sm btn-ghost" id="dash-open-tracker-btn">Task Tracker</button>
        </div>
        ${
          course_progress.length === 0
            ? '<div class="empty-state">Add assignments or tasks to see per-course progress.</div>'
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

      <!-- 7-Day Study Activity Chart -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">7-Day Study Activity</h2>
            <p class="card-subtitle">Completed study minutes per day from your planner</p>
          </div>
        </div>
        <div class="weekly-chart">
          ${weekly_activity
            .map((day) => {
              const heightPct = Math.round((day.completed_minutes / maxMinutes) * 100);
              return `
                <div class="chart-col" title="${day.date}: ${day.completed_minutes}m completed, ${day.tasks_completed} tasks done">
                  <div class="chart-val">${day.completed_minutes}m</div>
                  <div class="chart-bar-wrap">
                    <div class="chart-bar-fill" style="height: ${heightPct}%"></div>
                  </div>
                  <div class="chart-day">${escapeHtml(day.day)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </section>
  `;

  document.getElementById('dash-open-ai-btn')?.addEventListener('click', () => appActions.navigate('ai'));
  document.getElementById('dash-view-assignments-btn')?.addEventListener('click', () => appActions.navigate('assignments'));
  document.getElementById('dash-open-planner-btn')?.addEventListener('click', () => appActions.navigate('planner'));
  document.getElementById('dash-open-tracker-btn')?.addEventListener('click', () => appActions.navigate('tracker'));

  container.querySelectorAll('.dash-complete-assignment').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.updateAssignment(btn.dataset.id, { status: 'Completed' });
        showToast('Assignment marked as completed!', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('.dash-toggle-block').forEach((checkbox) => {
    checkbox.addEventListener('change', async () => {
      try {
        await api.updateStudyBlock(checkbox.dataset.id, { is_completed: checkbox.checked });
        showToast(checkbox.checked ? 'Study block completed!' : 'Study block reopened.', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
