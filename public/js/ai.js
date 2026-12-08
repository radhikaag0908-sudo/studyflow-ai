import { api } from './api.js';
import { escapeHtml, priorityClass, showToast } from './utils.js';

let lastPrompt = '';

export async function renderAiView(container, appActions) {
  const [statusInfo, suggestions] = await Promise.all([
    api.getAiStatus(),
    api.getAiSuggestions(lastPrompt)
  ]);

  const { workload_summary, priority_queue, recommended_blocks, study_tips, custom_answer } = suggestions;
  const workloadBadgeClass =
    workload_summary.status === 'Heavy'
      ? 'pill-danger'
      : workload_summary.status === 'Light'
      ? 'pill-success'
      : 'pill-primary';

  container.innerHTML = `
    <!-- AI Prompt & Engine Status -->
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">✨ AI Study Advisor</h2>
          <p class="card-subtitle">
            Analyzes your live assignments, deadlines, and today's planner to build actionable recommendations
          </p>
        </div>
        <span class="pill ${suggestions.engine === 'gemini' ? 'pill-success' : 'pill-primary'}">
          ${escapeHtml(suggestions.engine_label)}
        </span>
      </div>

      ${
        suggestions.fallback_note
          ? `<p class="demo-note" style="color: var(--warning);">${escapeHtml(suggestions.fallback_note)}</p>`
          : !statusInfo.gemini_configured
          ? `<p class="demo-note">Running on the built-in Rule-Based Smart Engine (works offline with zero API keys). To also enable Google Gemini responses, add <code>GEMINI_API_KEY</code> in <code>.env</code>.</p>`
          : ''
      }

      <form id="ai-prompt-form" class="toolbar" style="margin-top: 0.6rem;">
        <input
          type="text"
          id="ai-prompt-input"
          placeholder="Ask for study advice (e.g., What should I focus on first tonight? or How to prep for exams?)"
          value="${escapeHtml(lastPrompt)}"
          style="flex: 1; min-width: 240px;"
        />
        <button type="submit" class="btn btn-primary" id="ai-generate-btn">Generate Advice</button>
      </form>

      <div class="toolbar" style="margin-top: 0.65rem;">
        <button class="btn btn-sm btn-ghost ai-chip" data-q="What should I focus on first today?">What to focus on first?</button>
        <button class="btn btn-sm btn-ghost ai-chip" data-q="How should I plan my study time tonight?">Plan tonight's study time</button>
        <button class="btn btn-sm btn-ghost ai-chip" data-q="Give me exam revision and memorization tips">Exam revision strategy</button>
      </div>
    </section>

    <!-- AI Headline + Workload Summary -->
    <section class="ai-banner">
      <div class="ai-banner-text">
        <h3>Recommended Next Step</h3>
        <p>${escapeHtml(suggestions.headline)}</p>
        ${custom_answer ? `<p style="margin-top: 0.5rem; font-weight: 500;">💬 ${escapeHtml(custom_answer)}</p>` : ''}
      </div>
      <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 0.35rem;">
        <span class="pill ${workloadBadgeClass}">Workload: ${escapeHtml(workload_summary.status)}</span>
        <span class="stat-meta">${workload_summary.weekly_estimated_hours}h due in 7 days • ${workload_summary.active_assignments} active</span>
      </div>
    </section>

    <section class="grid-2">
      <!-- Priority Queue -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Smart Priority Ranking</h2>
            <p class="card-subtitle">Scored by deadline urgency, priority, and estimated hours</p>
          </div>
        </div>
        <div class="item-list">
          ${
            priority_queue.length === 0
              ? '<div class="empty-state">No active assignments to rank right now.</div>'
              : priority_queue
                  .map(
                    (item, idx) => `
                    <div class="list-item">
                      <div class="item-main">
                        <div class="item-title-row">
                          <span class="pill pill-primary">#${idx + 1}</span>
                          <span class="item-title">${escapeHtml(item.title)}</span>
                          <span class="pill ${priorityClass(item.priority)}">${escapeHtml(item.priority)}</span>
                        </div>
                        <div class="item-meta">
                          <span>📘 ${escapeHtml(item.course)}</span>
                          <span>⚡ Score: ${item.score}</span>
                        </div>
                        <p class="item-notes">${escapeHtml(item.reason)}</p>
                      </div>
                    </div>
                  `
                  )
                  .join('')
          }
        </div>
      </div>

      <!-- Suggested Study Blocks (One-click add to planner!) -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Suggested Study Blocks for Today</h2>
            <p class="card-subtitle">Add directly to your Daily Study Planner with one click</p>
          </div>
        </div>
        <div class="item-list">
          ${recommended_blocks
            .map(
              (b, index) => `
              <div class="list-item">
                <div class="item-main">
                  <div class="item-title-row">
                    <span class="item-title">${escapeHtml(b.title)}</span>
                  </div>
                  <div class="item-meta">
                    <span>🕒 ${escapeHtml(b.start_time)}</span>
                    <span>⏱ ${b.duration_minutes} min</span>
                    <span>📘 ${escapeHtml(b.course)}</span>
                  </div>
                  <p class="item-notes">${escapeHtml(b.reason)}</p>
                </div>
                <div class="item-actions">
                  <button class="btn btn-sm btn-secondary ai-add-block-btn" data-index="${index}">+ Add to Planner</button>
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    </section>

    <!-- Tailored Study Tips -->
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Personalized Study Tips</h2>
          <p class="card-subtitle">Practical habits matched to your current workload</p>
        </div>
      </div>
      <div class="item-list">
        ${study_tips
          .map(
            (tip, i) => `
            <div class="list-item">
              <div class="item-main">
                <div class="item-title-row">
                  <span class="pill pill-muted">Tip ${i + 1}</span>
                  <span>${escapeHtml(tip)}</span>
                </div>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    </section>
  `;

  document.getElementById('ai-prompt-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    lastPrompt = document.getElementById('ai-prompt-input').value;
    const btn = document.getElementById('ai-generate-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Thinking...';
    }
    await renderAiView(container, appActions);
  });

  container.querySelectorAll('.ai-chip').forEach((chip) => {
    chip.addEventListener('click', async () => {
      lastPrompt = chip.dataset.q;
      await renderAiView(container, appActions);
    });
  });

  container.querySelectorAll('.ai-add-block-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const block = recommended_blocks[Number(btn.dataset.index)];
      if (!block) return;
      try {
        await api.createStudyBlock({
          assignment_id: block.assignment_id,
          plan_date: block.plan_date,
          start_time: block.start_time,
          duration_minutes: block.duration_minutes,
          title: block.title,
          course: block.course
        });
        showToast('Study block added to today’s planner!', 'success');
        await appActions.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
