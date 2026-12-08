import express from 'express';
import { db, clearDemoData, seedDemoData } from '../db/database.js';

const router = express.Router();

function formatLocalDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDemoCounts() {
  const assignments = db.prepare('SELECT COUNT(*) AS c FROM assignments WHERE is_demo = 1').get().c;
  const tasks = db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE is_demo = 1').get().c;
  const studyBlocks = db.prepare('SELECT COUNT(*) AS c FROM study_blocks WHERE is_demo = 1').get().c;
  return {
    assignments,
    tasks,
    study_blocks: studyBlocks,
    total: assignments + tasks + studyBlocks
  };
}

/**
 * GET /api/dashboard
 * Compute live dashboard statistics, today's study summary, course progress, and 7-day activity.
 */
router.get('/dashboard', (req, res) => {
  const now = new Date();
  const todayStr = formatLocalDate(now);
  const allAssignments = db.prepare('SELECT * FROM assignments ORDER BY due_date ASC').all();
  const allTasks = db.prepare('SELECT * FROM tasks').all();
  const todayBlocks = db
    .prepare('SELECT * FROM study_blocks WHERE plan_date = ? ORDER BY start_time ASC')
    .all(todayStr);

  // Assignment metrics
  let overdue = 0;
  let dueWithin48h = 0;
  let completedAssignments = 0;
  let inProgressAssignments = 0;
  let todoAssignments = 0;

  for (const a of allAssignments) {
    if (a.status === 'Completed') {
      completedAssignments++;
      continue;
    }
    if (a.status === 'In Progress') inProgressAssignments++;
    else todoAssignments++;

    const due = new Date(a.due_date);
    const diffHours = (due.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < 0) overdue++;
    else if (diffHours <= 48) dueWithin48h++;
  }

  const totalAssignments = allAssignments.length;
  const assignmentCompletionRate =
    totalAssignments > 0 ? Math.round((completedAssignments / totalAssignments) * 100) : 0;

  // Task metrics
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.is_completed === 1).length;
  const taskCompletionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Today's study planner metrics
  const plannedMinutes = todayBlocks.reduce((sum, b) => sum + Number(b.duration_minutes || 0), 0);
  const completedMinutes = todayBlocks
    .filter((b) => b.is_completed === 1)
    .reduce((sum, b) => sum + Number(b.duration_minutes || 0), 0);

  // Upcoming active deadlines (top 5)
  const upcomingDeadlines = allAssignments
    .filter((a) => a.status !== 'Completed')
    .slice(0, 5);

  // Per-course progress breakdown (computed from assignments + tasks)
  const courseMap = new Map();
  for (const a of allAssignments) {
    if (!courseMap.has(a.course)) {
      courseMap.set(a.course, { course: a.course, total_items: 0, completed_items: 0 });
    }
    const entry = courseMap.get(a.course);
    entry.total_items++;
    if (a.status === 'Completed') entry.completed_items++;
  }
  for (const t of allTasks) {
    const c = t.course || 'General Study';
    if (!courseMap.has(c)) {
      courseMap.set(c, { course: c, total_items: 0, completed_items: 0 });
    }
    const entry = courseMap.get(c);
    entry.total_items++;
    if (t.is_completed === 1) entry.completed_items++;
  }

  const courseProgress = Array.from(courseMap.values()).map((entry) => ({
    ...entry,
    completion_rate:
      entry.total_items > 0 ? Math.round((entry.completed_items / entry.total_items) * 100) : 0
  }));

  // 7-day study activity (last 6 days + today)
  const weeklyActivity = [];
  for (let offset = -6; offset <= 0; offset++) {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    const dateStr = formatLocalDate(d);
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });

    const blockAgg = db
      .prepare(
        `SELECT
          COALESCE(SUM(duration_minutes), 0) AS planned_minutes,
          COALESCE(SUM(CASE WHEN is_completed = 1 THEN duration_minutes ELSE 0 END), 0) AS completed_minutes
         FROM study_blocks
         WHERE plan_date = ?`
      )
      .get(dateStr);

    const tasksCompletedOnDay = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM tasks
         WHERE is_completed = 1 AND substr(completed_at, 1, 10) = ?`
      )
      .get(dateStr).count;

    weeklyActivity.push({
      date: dateStr,
      day: dayLabel,
      planned_minutes: blockAgg.planned_minutes,
      completed_minutes: blockAgg.completed_minutes,
      tasks_completed: tasksCompletedOnDay
    });
  }

  res.json({
    assignments: {
      total: totalAssignments,
      completed: completedAssignments,
      in_progress: inProgressAssignments,
      todo: todoAssignments,
      overdue,
      due_within_48h: dueWithin48h,
      completion_rate: assignmentCompletionRate
    },
    tasks: {
      total: totalTasks,
      completed: completedTasks,
      pending: totalTasks - completedTasks,
      completion_rate: taskCompletionRate
    },
    today_study: {
      date: todayStr,
      total_blocks: todayBlocks.length,
      completed_blocks: todayBlocks.filter((b) => b.is_completed === 1).length,
      planned_minutes: plannedMinutes,
      completed_minutes: completedMinutes,
      blocks: todayBlocks
    },
    upcoming_deadlines: upcomingDeadlines,
    course_progress: courseProgress,
    weekly_activity: weeklyActivity,
    demo_counts: getDemoCounts()
  });
});

/**
 * GET /api/reminders
 * Categorize non-completed assignments into urgency buckets for deadline alerts.
 */
router.get('/reminders', (req, res) => {
  const now = new Date();
  const activeAssignments = db
    .prepare("SELECT * FROM assignments WHERE status != 'Completed' ORDER BY due_date ASC")
    .all();

  const overdue = [];
  const due_today = [];
  const due_soon = [];
  const upcoming = [];

  for (const a of activeAssignments) {
    const due = new Date(a.due_date);
    const diffHours = (due.getTime() - now.getTime()) / (1000 * 60 * 60);
    const item = { ...a, hours_remaining: Math.round(diffHours * 10) / 10 };

    if (diffHours < 0) {
      overdue.push(item);
    } else if (diffHours <= 24) {
      due_today.push(item);
    } else if (diffHours <= 72) {
      due_soon.push(item);
    } else if (diffHours <= 168) {
      upcoming.push(item);
    }
  }

  res.json({
    total_alerts: overdue.length + due_today.length + due_soon.length,
    overdue,
    due_today,
    due_soon,
    upcoming
  });
});

/**
 * POST /api/demo/clear
 * Remove all demo records while keeping user-entered records.
 */
router.post('/demo/clear', (req, res) => {
  clearDemoData();
  res.json({ cleared: true, demo_counts: getDemoCounts() });
});

/**
 * POST /api/demo/restore
 * Re-seed sample demo records if none are currently present.
 */
router.post('/demo/restore', (req, res) => {
  seedDemoData();
  res.json({ restored: true, demo_counts: getDemoCounts() });
});

export default router;
