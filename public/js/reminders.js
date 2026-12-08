import { api } from './api.js';
import {
  escapeHtml,
  formatDateTime,
  getUrgencyInfo,
  priorityClass,
  renderOriginBadge,
  showToast
} from './utils.js';

function renderReminderSection(title, subtitle, badgeClass, items, emptyMessage) {
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${escapeHtml(title)} <span class="pill ${badgeClass}">${items.length}</span></h2>
          <p class="card-subtitle">${escapeHtml(subtitle)}</p>
        </div>
      </div>
      <div class="item-list">
        ${
          items.length === 0
            ? `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`
            : items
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
                          <span>🕒 Due ${formatDateTime(a.due_date)}</span>
                          <span>⏱ ${a.estimated_hours}h estimated</span>
                        </div>
                      </div>
                      <div class="item-actions">
                        <button class="btn btn-sm btn-secondary rem-plan-btn"
                          data-id="${a.id}"
                          data-title="${escapeHtml(a.title)}"
                          data-course="${escapeHtml(a.course)}">
                          Schedule Study
                        </button>
                        <button class="btn btn-sm btn-success rem-complete-btn" data-id="${a.id}">Complete</button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    </section>
  `;
}

export async function renderRemindersView(container, appActions) {
  const reminders = await api.getReminders();
  const notifSupported = 'Notification' in window;
  const notifPermission = notifSupported ? Notification.permission : 'unsupported';

  container.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Browser Deadline Alerts</h2>
          <p class="card-subtitle">
            ${
              notifSupported
                ? `Current permission: <strong>${escapeHtml(notifPermission)}</strong>. Enable alerts to receive desktop notifications for overdue and 24-hour deadlines.`
                : 'Your browser does not support desktop notifications; in-app urgency alerts remain active below.'
            }
          </p>
        </div>
        ${
          notifSupported
            ? `<button class="btn btn-primary btn-sm" id="rem-notify-btn">
                ${notifPermission === 'granted' ? 'Send Test Deadline Alert' : 'Enable Desktop Notifications'}
              </button>`
            : ''
        }
      </div>
    </section>

    ${renderReminderSection(
      'Overdue Assignments',
      'Past their due date and still incomplete',
      'pill-danger',
      reminders.overdue,
      'Great job! No overdue assignments.'
    )}

    ${renderReminderSection(
      'Due Within 24 Hours',
      'Immediate focus required today',
      'pill-warning',
      reminders.due_today,
      'Nothing due in the next 24 hours.'
    )}

    ${renderReminderSection(
      'Due Within 3 Days',
      'Plan study sessions early to avoid last-minute cramming',
      'pill-primary',
      reminders.due_soon,
      'No assignments due in the 24h–72h window.'
    )}

    ${renderReminderSection(
      'Upcoming This Week (4–7 Days)',
      'On your radar for later this week',
      'pill-muted',
      reminders.upcoming,
      'No other deadlines in the next 7 days.'
    )}
  `;

  document.getElementById('rem-notify-btn')?.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    let permission = Notification.permission;
    if (permission !== 'granted') {
      permission = await Notification.requestPermission();
    }
    if (permission === 'granted') {
      const urgentCount = reminders.overdue.length + reminders.due_today.length;
      const body =
        urgentCount > 0
          ? `You have ${urgentCount} urgent assignment(s) (${reminders.overdue.length} overdue, ${reminders.due_today.length} due within 24h).`
          : 'All urgent deadlines are clear right now!';
      new Notification('StudyFlow AI Deadline Reminder', { body });
      showToast('Desktop notification sent!', 'success');
      renderRemindersView(container, appActions);
    } else {
      showToast('Notification permission was not granted.', 'error');
      renderRemindersView(container, appActions);
    }
  });

  container.querySelectorAll('.rem-complete-btn').forEach((btn) => {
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

  container.querySelectorAll('.rem-plan-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      appActions.openPlannerWithPrefill({
        assignment_id: btn.dataset.id,
        title: `Study: ${btn.dataset.title}`,
        course: btn.dataset.course
      });
    });
  });
}
