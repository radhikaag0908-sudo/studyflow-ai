import { api } from './api.js';
import { renderDashboardView } from './dashboard.js';
import { renderAssignmentsView } from './assignments.js';
import { renderRemindersView } from './reminders.js';
import { renderPlannerView, setPlannerPrefill } from './planner.js';
import { renderTrackerView } from './tracker.js';
import { renderAiView } from './ai.js';
import { showToast } from './utils.js';

const VIEW_META = {
  dashboard: {
    title: 'Student Dashboard',
    subtitle: 'Your live academic overview and daily priorities'
  },
  assignments: {
    title: 'Assignment Management',
    subtitle: 'Create, filter, and track all your coursework deadlines'
  },
  reminders: {
    title: 'Deadline Reminders',
    subtitle: 'Overdue and upcoming deadlines organized by urgency'
  },
  planner: {
    title: 'Daily Study Planner',
    subtitle: 'Schedule time-blocked study sessions and run focus timers'
  },
  tracker: {
    title: 'Task Completion Tracker',
    subtitle: 'Check off study subtasks and monitor progress by subject'
  },
  ai: {
    title: 'AI Study Advisor',
    subtitle: 'Smart prioritization, workload insights, and study plan suggestions'
  }
};

let currentView = 'dashboard';

// Shared Pomodoro Timer State across views
const TIMER_DURATIONS = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60
};

const timerState = {
  mode: 'focus',
  secondsLeft: TIMER_DURATIONS.focus,
  running: false,
  intervalId: null,
  completedSessions: 0
};

function formatTimer(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function updateTimerDisplays() {
  const formatted = formatTimer(timerState.secondsLeft);
  const sideClock = document.getElementById('sidebar-timer-display');
  const sideMode = document.getElementById('sidebar-timer-mode');
  const sideToggle = document.getElementById('sidebar-timer-toggle');
  const plannerClock = document.getElementById('planner-timer-display');
  const plannerToggle = document.getElementById('planner-timer-toggle');

  if (sideClock) sideClock.textContent = formatted;
  if (sideMode) {
    sideMode.textContent =
      timerState.mode === 'focus' ? '25m Focus' : timerState.mode === 'short' ? '5m Break' : '15m Break';
  }
  if (sideToggle) sideToggle.textContent = timerState.running ? 'Pause' : 'Start';
  if (plannerClock) plannerClock.textContent = formatted;
  if (plannerToggle) plannerToggle.textContent = timerState.running ? 'Pause' : 'Start Focus';
}

function stopTimerInterval() {
  if (timerState.intervalId) {
    clearInterval(timerState.intervalId);
    timerState.intervalId = null;
  }
  timerState.running = false;
}

function toggleTimer() {
  if (timerState.running) {
    stopTimerInterval();
    updateTimerDisplays();
    return;
  }

  timerState.running = true;
  timerState.intervalId = setInterval(() => {
    if (timerState.secondsLeft > 0) {
      timerState.secondsLeft -= 1;
      updateTimerDisplays();
      return;
    }

    stopTimerInterval();
    if (timerState.mode === 'focus') {
      timerState.completedSessions += 1;
      showToast('Focus session complete! Time for a short break.', 'success');
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('StudyFlow AI Focus Timer', {
          body: '25-minute focus session completed! Take a 5-minute break.'
        });
      }
      setTimerMode('short');
    } else {
      showToast('Break finished! Ready for another focus sprint.', 'success');
      setTimerMode('focus');
    }
    if (currentView === 'planner') {
      renderCurrentView();
    }
  }, 1000);

  updateTimerDisplays();
}

function resetTimer() {
  stopTimerInterval();
  timerState.secondsLeft = TIMER_DURATIONS[timerState.mode];
  updateTimerDisplays();
}

function setTimerMode(mode) {
  if (!TIMER_DURATIONS[mode]) return;
  stopTimerInterval();
  timerState.mode = mode;
  timerState.secondsLeft = TIMER_DURATIONS[mode];
  updateTimerDisplays();
}

// Navigation & Sidebar
function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
}

function openMobileSidebar() {
  document.getElementById('sidebar')?.classList.add('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
}

async function navigate(viewName) {
  if (!VIEW_META[viewName]) return;
  currentView = viewName;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  const meta = VIEW_META[viewName];
  document.getElementById('page-title').textContent = meta.title;
  document.getElementById('page-subtitle').textContent = meta.subtitle;

  closeMobileSidebar();
  await renderCurrentView();
}

async function updateGlobalIndicators() {
  try {
    const [reminders, dashboard] = await Promise.all([api.getReminders(), api.getDashboard()]);
    const alertCount = reminders.total_alerts;

    const navBadge = document.getElementById('nav-reminder-badge');
    const topBadge = document.getElementById('topbar-alert-count');
    [navBadge, topBadge].forEach((el) => {
      if (!el) return;
      el.textContent = String(alertCount);
      el.classList.toggle('hidden', alertCount === 0);
    });

    const demoTotal = dashboard.demo_counts?.total ?? 0;
    const demoPill = document.getElementById('demo-count-pill');
    const clearBtn = document.getElementById('clear-demo-btn');
    const restoreBtn = document.getElementById('restore-demo-btn');

    if (demoPill) {
      demoPill.textContent = demoTotal === 1 ? '1 item' : `${demoTotal} items`;
    }
    if (clearBtn) clearBtn.classList.toggle('hidden', demoTotal === 0);
    if (restoreBtn) restoreBtn.classList.toggle('hidden', demoTotal > 0);
  } catch {
    // Non-blocking header indicator update
  }
}

// Assignment Modal
function defaultDueInputValue() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T23:59`;
}

function openAssignmentModal(existing = null) {
  const modal = document.getElementById('assignment-modal');
  document.getElementById('modal-title').textContent = existing ? 'Edit Assignment' : 'New Assignment';
  document.getElementById('assignment-id').value = existing ? existing.id : '';
  document.getElementById('assignment-title').value = existing ? existing.title : '';
  document.getElementById('assignment-course').value = existing ? existing.course : '';
  document.getElementById('assignment-due').value = existing
    ? existing.due_date.slice(0, 16)
    : defaultDueInputValue();
  document.getElementById('assignment-priority').value = existing ? existing.priority : 'Medium';
  document.getElementById('assignment-hours').value = existing ? existing.estimated_hours : 2;
  document.getElementById('assignment-status').value = existing ? existing.status : 'To Do';
  document.getElementById('assignment-notes').value = existing ? existing.notes || '' : '';

  modal.classList.remove('hidden');
  document.getElementById('assignment-title').focus();
}

function closeAssignmentModal() {
  document.getElementById('assignment-modal')?.classList.add('hidden');
}

const appActions = {
  navigate,
  refreshAll: async () => {
    await Promise.all([updateGlobalIndicators(), renderCurrentView()]);
  },
  openAssignmentModal,
  openPlannerWithPrefill: async (prefill) => {
    setPlannerPrefill(prefill);
    await navigate('planner');
  },
  getTimerState: () => timerState,
  toggleTimer,
  resetTimer,
  setTimerMode,
  formatTimer
};

async function renderCurrentView() {
  const container = document.getElementById('view-container');
  if (!container) return;

  try {
    if (currentView === 'dashboard') {
      await renderDashboardView(container, appActions);
    } else if (currentView === 'assignments') {
      await renderAssignmentsView(container, appActions);
    } else if (currentView === 'reminders') {
      await renderRemindersView(container, appActions);
    } else if (currentView === 'planner') {
      await renderPlannerView(container, appActions);
    } else if (currentView === 'tracker') {
      await renderTrackerView(container, appActions);
    } else if (currentView === 'ai') {
      await renderAiView(container, appActions);
    }
  } catch (err) {
    container.innerHTML = `<div class="card"><p style="color: var(--danger);">Error loading view: ${err.message}</p></div>`;
  }
}

function bindGlobalEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  document.getElementById('mobile-menu-btn')?.addEventListener('click', openMobileSidebar);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('topbar-reminders-btn')?.addEventListener('click', () => navigate('reminders'));
  document.getElementById('quick-add-assignment-btn')?.addEventListener('click', () => openAssignmentModal());

  // Sidebar timer buttons
  document.getElementById('sidebar-timer-toggle')?.addEventListener('click', () => {
    toggleTimer();
    if (currentView === 'planner') renderCurrentView();
  });
  document.getElementById('sidebar-timer-reset')?.addEventListener('click', () => {
    resetTimer();
    if (currentView === 'planner') renderCurrentView();
  });

  // Demo Data buttons
  document.getElementById('clear-demo-btn')?.addEventListener('click', async () => {
    try {
      await api.clearDemoData();
      showToast('Sample demo data cleared. Your personal entries remain intact.', 'success');
      await appActions.refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('restore-demo-btn')?.addEventListener('click', async () => {
    try {
      await api.restoreDemoData();
      showToast('Sample demo data restored.', 'success');
      await appActions.refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Modal close & submit
  document.getElementById('modal-close-btn')?.addEventListener('click', closeAssignmentModal);
  document.getElementById('modal-cancel-btn')?.addEventListener('click', closeAssignmentModal);
  document.getElementById('modal-close-backdrop')?.addEventListener('click', closeAssignmentModal);

  document.getElementById('assignment-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('assignment-id').value;
    const payload = {
      title: document.getElementById('assignment-title').value,
      course: document.getElementById('assignment-course').value,
      due_date: document.getElementById('assignment-due').value,
      priority: document.getElementById('assignment-priority').value,
      estimated_hours: Number(document.getElementById('assignment-hours').value),
      status: document.getElementById('assignment-status').value,
      notes: document.getElementById('assignment-notes').value
    };

    try {
      if (id) {
        await api.updateAssignment(id, payload);
        showToast('Assignment updated!', 'success');
      } else {
        await api.createAssignment(payload);
        showToast('Assignment created!', 'success');
      }
      closeAssignmentModal();
      await appActions.refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Initialize app
bindGlobalEvents();
updateTimerDisplays();
appActions.refreshAll();
