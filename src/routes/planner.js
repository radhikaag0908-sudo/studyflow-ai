import express from 'express';
import { db } from '../db/database.js';

const router = express.Router();

function getTodayDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * GET /api/planner?date=YYYY-MM-DD
 * Retrieve study blocks for a specific date (defaults to today) along with day summary.
 */
router.get('/', (req, res) => {
  const date = req.query.date || getTodayDateString();

  const blocks = db.prepare(`
    SELECT sb.*, a.title AS assignment_title
    FROM study_blocks sb
    LEFT JOIN assignments a ON a.id = sb.assignment_id
    WHERE sb.plan_date = ?
    ORDER BY sb.start_time ASC, sb.id ASC
  `).all(date);

  const plannedMinutes = blocks.reduce((sum, b) => sum + Number(b.duration_minutes || 0), 0);
  const completedMinutes = blocks
    .filter((b) => b.is_completed === 1)
    .reduce((sum, b) => sum + Number(b.duration_minutes || 0), 0);

  res.json({
    date,
    blocks,
    summary: {
      total_blocks: blocks.length,
      completed_blocks: blocks.filter((b) => b.is_completed === 1).length,
      planned_minutes: plannedMinutes,
      completed_minutes: completedMinutes
    }
  });
});

/**
 * POST /api/planner
 * Create a new user-entered study block (is_demo = 0).
 */
router.post('/', (req, res) => {
  const {
    assignment_id = null,
    plan_date = getTodayDateString(),
    start_time,
    duration_minutes = 60,
    title,
    course = ''
  } = req.body;

  if (!title || !title.trim() || !start_time || !plan_date) {
    return res.status(400).json({ error: 'Title, date, and start time are required.' });
  }

  let linkedAssignmentId = assignment_id ? Number(assignment_id) : null;
  let resolvedCourse = course.trim();

  if (linkedAssignmentId) {
    const assignment = db.prepare('SELECT id, course FROM assignments WHERE id = ?').get(linkedAssignmentId);
    if (!assignment) {
      linkedAssignmentId = null;
    } else if (!resolvedCourse) {
      resolvedCourse = assignment.course;
    }
  }

  const safeDuration = Math.max(15, Math.min(480, Number(duration_minutes) || 60));

  const result = db.prepare(`
    INSERT INTO study_blocks (assignment_id, plan_date, start_time, duration_minutes, title, course, is_completed, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, 0, 0)
  `).run(linkedAssignmentId, plan_date, start_time, safeDuration, title.trim(), resolvedCourse || 'General Study');

  const created = db.prepare(`
    SELECT sb.*, a.title AS assignment_title
    FROM study_blocks sb
    LEFT JOIN assignments a ON a.id = sb.assignment_id
    WHERE sb.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json({ block: created });
});

/**
 * PATCH /api/planner/:id
 * Toggle completion or edit an existing study block.
 */
router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM study_blocks WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Study block not found.' });
  }

  const nextTitle = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  if (!nextTitle) {
    return res.status(400).json({ error: 'Study block title cannot be empty.' });
  }

  const nextCompleted =
    req.body.is_completed !== undefined ? (req.body.is_completed ? 1 : 0) : existing.is_completed;
  const nextStartTime = req.body.start_time || existing.start_time;
  const nextDuration =
    req.body.duration_minutes !== undefined
      ? Math.max(15, Math.min(480, Number(req.body.duration_minutes) || existing.duration_minutes))
      : existing.duration_minutes;
  const nextCourse = req.body.course !== undefined ? String(req.body.course).trim() : existing.course;

  db.prepare(`
    UPDATE study_blocks
    SET title = ?, start_time = ?, duration_minutes = ?, course = ?, is_completed = ?
    WHERE id = ?
  `).run(nextTitle, nextStartTime, nextDuration, nextCourse, nextCompleted, id);

  const updated = db.prepare(`
    SELECT sb.*, a.title AS assignment_title
    FROM study_blocks sb
    LEFT JOIN assignments a ON a.id = sb.assignment_id
    WHERE sb.id = ?
  `).get(id);

  res.json({ block: updated });
});

/**
 * DELETE /api/planner/:id
 * Remove a study block.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM study_blocks WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Study block not found.' });
  }
  res.json({ deleted: true, id });
});

export default router;
