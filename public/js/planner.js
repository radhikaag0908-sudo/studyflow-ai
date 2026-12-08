import { api } from './api.js';
import {
  escapeHtml,
  formatShortDate,
  getTodayDateString,
  renderOriginBadge,
  showToast
} from './utils.js';

let selectedPlanDate = getTodayDateString();
let pendingPrefill = null;

export function setPlannerPrefill(prefill) {
  pendingPrefill = prefill;
  selectedPlanDate = getTodayDateString();
}

export async function renderPlannerView(container, appActions) {
  const [plannerData, assignmentsData] = await Promise.all([
    api.getPlanner(selectedPlanDate),
    api.getAssignments()
  ]);

  const activeAssignments = assignmentsData.assignments.filter((a) => a.status !== 'Completed');
  const { blocks, summary } = plannerData;
  const completionPct =
    summary.planned_minutes > 0
      ? Math.round((summary.completed_minutes / summary.planned_minutes) * 100)
      : 0;

  const timerState = appActions.getTimerState();

  container.innerHTML = `
    <section class="grid-3-2">
      <!-- Add Study Block Form -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Schedule a Study Block</h2>
            <p class="card-subtitle">Plan focused time slots for ${formatShortDate(selectedPlanDate)}</p>
          </div>
          <div class="toolbar">
            <label for="planner-date-picker" class="stat-label">Date:</label>
            <input type="date" id="planner-date-picker" value="${escapeHtml(selectedPlanDate)}" style="width: auto;" />
          </div>
        </div>

        <form id="planner-form" class="form-stack">
          <div class="form-row">
            <div class="form-group">
              <label for="plan-assignment">Link Assignment (optional)</label>
              <select id="plan-assignment">
                <option value="">-- Standalone Study Session --</option>
                ${activeAssignments
                  .map(
                    (a) =>
                      `<option value="${a.id}" data-course="${escapeHtml(a.course)}" ${
                        pendingPrefill && String(pendingPrefill.assignment_id) === String(a.id) ? 'selected' : ''
                      }>${escapeHtml(a.title)} (${escapeHtml(a.course)})</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label for="plan-course">Course / Subject</label>
              <input
                type="text"
                id="plan-course"
                placeholder="e.g., CS 201"
                value="${escapeHtml(pendingPrefill?.course || '')}"
              />
            </div>
          </div>

          <div class="form-group">
            <label for="plan-title">Study Session Goal *</label>
            <input
              type="text"
              id="plan-title"
              required
              placeholder="e.g., Complete Chapter 5 practice problems"
              value="${escapeHtml(pendingPrefill?.title || '')}"
            />
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="plan-time">Start Time *</label>
              <input type="time" id="plan-time" required value="18:00" />
            </div>
            <div class="form-group">
              <label for="plan-duration">Duration (minutes)</label>
              <select id="plan-duration">
                <option value="25">25 min (Pomodoro)</option>
                <option value="45">45 min</option>
                <option value="60" selected>60 min</option>
                <option value="90">90 min (Deep Work)</option>
                <option value="120">120 min</option>
              </select>
            </div>
          </div>

          <div>
            <button type="submit" class="btn btn-primary">+ Add to Daily Plan</button>
          </div>
        </form>
      </div>

      <!-- Pomodoro Focus Timer -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Pomodoro Focus Timer</h2>
            <p class="card-subtitle">Stay focused during your scheduled blocks</p>
          </div>
          <span class="pill pill-primary">${timerState.completedSessions} sessions done</span>
        </div>

        <div class="pomodoro-modes">
          <button class="btn btn-sm ${timerState.mode === 'focus' ? 'btn-primary' : 'btn-ghost'}" data-timer-mode="focus">Focus (25m)</button>
          <button class="btn btn-sm ${timerState.mode === 'short' ? 'btn-primary' : 'btn-ghost'}" data-timer-mode="short">Short Break (5m)</button>
          <button class="btn btn-sm ${timerState.mode === 'long' ? 'btn-primary' : 'btn-ghost'}" data-timer-mode="long">Long Break (15m)</button>
        </div>

        <div id="planner-timer-display" class="pomodoro-display">${appActions.formatTimer(timerState.secondsLeft)}</div>

        <div class="pomodoro-controls">
          <button id="planner-timer-toggle" class="btn btn-primary">
            ${timerState.running ? 'Pause' : 'Start Focus'}
          </button>
          <button id="planner-timer-reset" class="btn btn-ghost">Reset</button>
        </div>
      </div>
    </section>

    <!-- Day Schedule List -->
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Study Schedule for ${formatShortDate(selectedPlanDate)}</h2>
          <p class="card-subtitle">
            ${summary.completed_blocks}/${summary.total_blocks} blocks done •
            ${summary.completed_minutes}m / ${summary.planned_minutes}m completed (${completionPct}%)
          </p>
        </div>
      </div>

      <div class="progress-track" style="margin-bottom: 1rem;">
        <div class="progress-fill" style="width: ${completionPct}%"></div>
      </div>

      <div class="item-list">
        ${
          blocks.length === 0
            ? '<div class="empty-state">No study blocks scheduled for this date. Add one above or ask the AI Study Advisor for suggestions!</div>'
            : blocks
                .map(
                  (b) => `
                  <div class="list-item ${b.is_demo ? 'is-demo-item' : ''} ${b.is_completed ? 'is-completed' : ''}">
                    <label class="check-label">
                      <input type="checkbox" class="plan-toggle-check" data-id="${b.id}" ${b.is_completed ? 'checked' : ''} />
                      <div class="item-main">
                        <div class="item-title-row">
                          <span class="item-title">${escapeHtml(b.title)}</span>
                          ${renderOriginBadge(b)}
                          ${b.assignment_title ? `<span class="pill pill-primary">Linked: ${escapeHtml(b.assignment_title)}</span>` : ''}
                        </div>
                        <div class="item-meta">
                          <span>🕒 ${escapeHtml(b.start_time)}</span>
                          <span>⏱ ${b.duration_minutes} minutes</span>
                          <span>📘 ${escapeHtml(b.course)}</span>
                        </div>
                      </div>
                    </label>
                    <div class="item-actions">
                      <button class="btn btn-sm btn-outline-danger plan-delete-btn" data-id="${b.id}">Delete</button>
                    </div>
                  </div>
                `
                )
                .join('')
        }
      </div>
    </section>
  `;

  pendingPrefill = null;

  document.getElementById('planner-date-picker')?.addEventListener('change', (e) => {
    selectedPlanDate = e.target.value || getTodayDateString();
    renderPlannerView(container, appActions);
  });

  document.getElementById('plan-assignment')?.addEventListener('change', (e) => {
    const selectedOpt = e.target.selectedOptions[0];
    const course = selectedOpt?.dataset?.course || '';
    const courseInput = document.getElementById('plan-course');
    if (course && courseInput && !courseInput.value.trim()) {
      courseInput.value = course;
    }
  });

  document.getElementById('planner-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      assignment_id: document.getElementById('plan-assignment').value || null,
      plan_date: selectedPlanDate,
      start_time: document.getElementById('plan-time').value,
      duration_minutes: Number(document.getElementById('plan-duration').value),
      title: document.getElementById('plan-title').value,
      course: document.getElementById('plan-course').value
    };

    try {
      await api.createStudyBlock(payload);
      showToast('Study block added to your schedule!', 'success');
      await appActions.refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelectorAll('.plan-toggle-check').forEach((cb) => {
    cb.addEventListener('change', async () => {
      try {
        await api.updateStudyBlock(cb.dataset.id, { is_completed: cb.checked });
        showToast(cb.checked ? 'Study block completed!' : 'Study block unchecked.', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('.plan-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.deleteStudyBlock(btn.dataset.id);
        showToast('Study block removed.', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Pomodoro buttons
  container.querySelectorAll('[data-timer-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appActions.setTimerMode(btn.dataset.timerMode);
      renderPlannerView(container, appActions);
    });
  });

  document.getElementById('planner-timer-toggle')?.addEventListener('click', () => {
    appActions.toggleTimer();
    renderPlannerView(container, appActions);
  });

  document.getElementById('planner-timer-reset')?.addEventListener('click', () => {
    appActions.resetTimer();
    renderPlannerView(container, appActions);
  });
}
