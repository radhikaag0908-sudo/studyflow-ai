import { db } from '../db/database.js';

function getTodayDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Gather live academic context from SQLite so every recommendation reflects real student data.
 */
function gatherAcademicContext() {
  const now = new Date();
  const todayStr = getTodayDateString();

  const assignments = db.prepare(`
    SELECT
      a.*,
      COUNT(t.id) AS task_total,
      COALESCE(SUM(CASE WHEN t.is_completed = 1 THEN 1 ELSE 0 END), 0) AS task_done
    FROM assignments a
    LEFT JOIN tasks t ON t.assignment_id = a.id
    GROUP BY a.id
    ORDER BY a.due_date ASC
  `).all();

  const pendingTasks = db
    .prepare('SELECT * FROM tasks WHERE is_completed = 0 ORDER BY due_date ASC, id DESC')
    .all();

  const todayBlocks = db
    .prepare('SELECT * FROM study_blocks WHERE plan_date = ? ORDER BY start_time ASC')
    .all(todayStr);

  const scoredActive = assignments
    .filter((a) => a.status !== 'Completed')
    .map((a) => {
      const due = new Date(a.due_date);
      const hoursLeft = (due.getTime() - now.getTime()) / (1000 * 60 * 60);

      let urgencyScore = 10;
      let urgencyLabel = 'Upcoming';

      if (hoursLeft < 0) {
        urgencyScore = 110 + Math.min(40, Math.abs(hoursLeft) / 2);
        urgencyLabel = `Overdue by ${Math.max(1, Math.round(Math.abs(hoursLeft)))}h`;
      } else if (hoursLeft <= 24) {
        urgencyScore = 90;
        urgencyLabel = `Due in ${Math.max(1, Math.round(hoursLeft))}h`;
      } else if (hoursLeft <= 72) {
        urgencyScore = 65;
        urgencyLabel = `Due in ${Math.ceil(hoursLeft / 24)} days`;
      } else if (hoursLeft <= 168) {
        urgencyScore = 35;
        urgencyLabel = `Due in ${Math.ceil(hoursLeft / 24)} days`;
      }

      const priorityWeight = a.priority === 'High' ? 30 : a.priority === 'Medium' ? 15 : 5;
      const hoursWeight = Math.min(20, Number(a.estimated_hours || 1) * 3);
      const totalScore = Math.round(urgencyScore + priorityWeight + hoursWeight);

      const remainingTasks = Math.max(0, Number(a.task_total) - Number(a.task_done));
      const isScheduledToday = todayBlocks.some((b) => b.assignment_id === a.id && b.is_completed === 0);

      return {
        ...a,
        hours_left: Math.round(hoursLeft * 10) / 10,
        urgency_label: urgencyLabel,
        score: totalScore,
        remaining_tasks: remainingTasks,
        is_scheduled_today: isScheduledToday
      };
    })
    .sort((a, b) => b.score - a.score);

  return {
    todayStr,
    assignments,
    scoredActive,
    pendingTasks,
    todayBlocks
  };
}

/**
 * Suggest a clean next start time today (rounded to next 30-min slot) avoiding overlap with existing blocks.
 */
function pickAvailableStartTime(existingBlocks, indexOffset = 0) {
  const occupied = new Set(existingBlocks.map((b) => b.start_time));
  const now = new Date();
  let hour = Math.max(8, now.getHours() + 1 + indexOffset);
  if (hour > 21) hour = 18 + (indexOffset % 3);

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidateHour = (hour + attempt) % 24;
    const slot = `${String(candidateHour).padStart(2, '0')}:00`;
    if (!occupied.has(slot)) {
      return slot;
    }
  }
  return '19:00';
}

/**
 * Deterministic rule-based study recommendation engine (works with zero API keys).
 */
function buildRuleBasedSuggestions(context, userPrompt = '') {
  const { todayStr, scoredActive, pendingTasks, todayBlocks } = context;

  const activeHoursThisWeek = scoredActive
    .filter((a) => a.hours_left <= 168)
    .reduce((sum, a) => sum + Number(a.estimated_hours || 2), 0);

  const plannedMinutesToday = todayBlocks.reduce((sum, b) => sum + Number(b.duration_minutes || 0), 0);
  const completedMinutesToday = todayBlocks
    .filter((b) => b.is_completed === 1)
    .reduce((sum, b) => sum + Number(b.duration_minutes || 0), 0);

  if (scoredActive.length === 0 && pendingTasks.length === 0) {
    return {
      engine: 'rule-based',
      engine_label: 'Smart Rule-Based Engine',
      generated_at: new Date().toISOString(),
      headline: 'You are completely caught up on all assignments and tasks!',
      workload_summary: {
        active_assignments: 0,
        pending_tasks: 0,
        weekly_estimated_hours: 0,
        planned_minutes_today: plannedMinutesToday,
        completed_minutes_today: completedMinutesToday,
        status: 'Light'
      },
      priority_queue: [],
      recommended_blocks: [
        {
          assignment_id: null,
          plan_date: todayStr,
          start_time: pickAvailableStartTime(todayBlocks, 0),
          duration_minutes: 45,
          title: 'Preview next week lecture notes & flashcards',
          course: 'General Study',
          reason: 'Great time to get ahead while your queue is clear.'
        }
      ],
      study_tips: [
        'Use 25-minute review sessions to preview upcoming course modules before lectures.',
        'Add new assignments or exam dates as soon as your syllabus updates so reminders stay accurate.'
      ],
      custom_answer: userPrompt
        ? `Based on your current records, you have zero pending assignments. Regarding "${userPrompt}", this is an ideal window for light spaced-repetition review or organizing next week's syllabus.`
        : ''
    };
  }

  const top = scoredActive[0];
  let headline = 'Focus on your highest-priority upcoming work.';
  if (top) {
    if (top.hours_left < 0) {
      headline = `Urgent: Start with "${top.title}" (${top.course}) — ${top.urgency_label}.`;
    } else if (top.hours_left <= 24) {
      headline = `Top priority today: Complete "${top.title}" (${top.urgency_label}).`;
    } else {
      headline = `Recommended focus: Make steady progress on "${top.title}" (${top.urgency_label}).`;
    }
  }

  const priorityQueue = scoredActive.slice(0, 4).map((a) => {
    const reasons = [a.urgency_label, `${a.priority} priority`, `${a.estimated_hours}h est.`];
    if (a.remaining_tasks > 0) {
      reasons.push(`${a.remaining_tasks} subtask${a.remaining_tasks > 1 ? 's' : ''} left`);
    }
    if (!a.is_scheduled_today) {
      reasons.push('not yet scheduled today');
    }
    return {
      id: a.id,
      title: a.title,
      course: a.course,
      priority: a.priority,
      status: a.status,
      urgency_label: a.urgency_label,
      score: a.score,
      reason: reasons.join(' • ')
    };
  });

  // Suggest up to 3 concrete study blocks for top unscheduled assignments
  const unscheduledTop = scoredActive.filter((a) => !a.is_scheduled_today).slice(0, 3);
  const blockCandidates = unscheduledTop.length > 0 ? unscheduledTop : scoredActive.slice(0, 2);

  const recommendedBlocks = blockCandidates.map((a, idx) => {
    const duration = a.estimated_hours >= 3 ? 60 : 45;
    return {
      assignment_id: a.id,
      plan_date: todayStr,
      start_time: pickAvailableStartTime(todayBlocks, idx),
      duration_minutes: duration,
      title: `Work on ${a.title}`,
      course: a.course,
      reason: `${a.urgency_label} • ${a.priority} priority`
    };
  });

  // Workload status
  let workloadStatus = 'Balanced';
  if (scoredActive.some((a) => a.hours_left < 0) || activeHoursThisWeek >= 12) {
    workloadStatus = 'Heavy';
  } else if (activeHoursThisWeek <= 4) {
    workloadStatus = 'Light';
  }

  // Contextual study tips
  const studyTips = [];
  if (scoredActive.some((a) => a.hours_left < 0)) {
    studyTips.push(
      'Tackle overdue work in a focused 25-minute Pomodoro sprint first—starting the hardest 10 minutes breaks procrastination.'
    );
  }
  if (unscheduledTop.length > 0) {
    studyTips.push(
      `You have ${unscheduledTop.length} high-priority assignment(s) without a study block today. Use "Add to Planner" below to lock in a time slot.`
    );
  }
  if (pendingTasks.length >= 4) {
    studyTips.push(
      `Break big assignments into 20-minute subtasks—you currently have ${pendingTasks.length} pending tasks to check off for quick momentum.`
    );
  }
  if (activeHoursThisWeek > 6) {
    studyTips.push(
      `You have ~${activeHoursThisWeek.toFixed(1)} estimated hours of work due within 7 days. Split sessions across multiple days instead of cramming.`
    );
  }
  if (studyTips.length < 2) {
    studyTips.push(
      'After each 50-minute study block, take a 10-minute screen-free break to boost memory retention.'
    );
  }

  // Tailor response if the user asked a specific study question
  let customAnswer = '';
  const q = userPrompt.trim().toLowerCase();
  if (q) {
    if (q.includes('focus') || q.includes('first') || q.includes('start') || q.includes('today')) {
      customAnswer = top
        ? `Start with "${top.title}" (${top.course}) because it scored highest for urgency (${top.urgency_label}) and priority (${top.priority}). Commit to one ${recommendedBlocks[0]?.duration_minutes || 45}-minute block right away.`
        : 'Pick one 25-minute review block on your next upcoming course.';
    } else if (q.includes('exam') || q.includes('quiz') || q.includes('memorize') || q.includes('revise')) {
      customAnswer =
        'Use active recall + spaced repetition: study a concept for 20 minutes, close your notes, write down everything you remember, and immediately practice past problems on the gaps.';
    } else if (q.includes('time') || q.includes('schedule') || q.includes('plan') || q.includes('procrastinat')) {
      customAnswer = `You currently have ${plannedMinutesToday} minutes planned today (${completedMinutesToday} completed). Lock in the suggested study blocks below and start the built-in Pomodoro timer for 25 minutes—momentum follows action.`;
    } else {
      customAnswer = top
        ? `For "${userPrompt.trim()}": prioritize "${top.title}" (${top.urgency_label}) first, break it into 2–3 small checklist tasks in the Task Tracker, and schedule a focused study block today.`
        : `For "${userPrompt.trim()}": break the topic into 25-minute Pomodoro blocks and verify your understanding with practice questions.`;
    }
  }

  return {
    engine: 'rule-based',
    engine_label: 'Smart Rule-Based Engine',
    generated_at: new Date().toISOString(),
    headline,
    workload_summary: {
      active_assignments: scoredActive.length,
      pending_tasks: pendingTasks.length,
      weekly_estimated_hours: Math.round(activeHoursThisWeek * 10) / 10,
      planned_minutes_today: plannedMinutesToday,
      completed_minutes_today: completedMinutesToday,
      status: workloadStatus
    },
    priority_queue: priorityQueue,
    recommended_blocks: recommendedBlocks,
    study_tips: studyTips,
    custom_answer: customAnswer
  };
}

/**
 * Optional Google Gemini API enhancement grounded in the student's real database state.
 * Falls back cleanly to the rule-based engine if no key is configured or if the request fails.
 */
export async function generateStudySuggestions(userPrompt = '') {
  const context = gatherAcademicContext();
  const baseResult = buildRuleBasedSuggestions(context, userPrompt);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ...baseResult,
      gemini_configured: false
    };
  }

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const compactContext = {
    today: context.todayStr,
    active_assignments: context.scoredActive.slice(0, 6).map((a) => ({
      title: a.title,
      course: a.course,
      due_date: a.due_date,
      urgency: a.urgency_label,
      priority: a.priority,
      estimated_hours: a.estimated_hours,
      status: a.status
    })),
    pending_tasks: context.pendingTasks.slice(0, 8).map((t) => ({
      title: t.title,
      course: t.course
    })),
    today_planned_blocks: context.todayBlocks.map((b) => ({
      time: b.start_time,
      duration_minutes: b.duration_minutes,
      title: b.title,
      completed: b.is_completed === 1
    }))
  };

  const promptText = `You are a helpful AI Academic Productivity Advisor for a college student.
Given the student's live schedule data below, return ONLY valid JSON (no markdown fences) with keys:
- "headline": 1 short encouraging sentence telling them what to focus on next.
- "study_tips": array of 3 concise, practical study tips tailored to their actual courses and deadlines.
- "custom_answer": concise helpful answer to the student's question (or empty string if no question).

Student Question: "${userPrompt || 'What should I focus on today?'}"
Student Data: ${JSON.stringify(compactContext)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      return {
        ...baseResult,
        gemini_configured: true,
        fallback_note: `Gemini API returned ${response.status}; showing built-in smart engine results.`
      };
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);

    return {
      ...baseResult,
      engine: 'gemini',
      engine_label: `Google Gemini (${model})`,
      gemini_configured: true,
      headline: parsed.headline || baseResult.headline,
      study_tips:
        Array.isArray(parsed.study_tips) && parsed.study_tips.length > 0
          ? parsed.study_tips.slice(0, 4)
          : baseResult.study_tips,
      custom_answer: parsed.custom_answer || baseResult.custom_answer
    };
  } catch {
    return {
      ...baseResult,
      gemini_configured: true,
      fallback_note: 'Could not reach Gemini API; showing built-in smart engine results.'
    };
  }
}

export function getAiEngineStatus() {
  const hasKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  return {
    gemini_configured: hasKey,
    model: hasKey ? (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim() : null,
    active_mode: hasKey ? 'Hybrid (Gemini + Rule-Based Fallback)' : 'Built-in Rule-Based Smart Engine'
  };
}
