import express from 'express';
import { db } from '../db/database.js';

const router = express.Router();

/**
 * GET /api/tasks
 * List tasks with optional assignment_id or completion status filter.
 */
router.get('/', (req, res) => {
  const { assignment_id, status } = req.query;
  const conditions = [];
  const params = [];

  if (assignment_id) {
    conditions.push('t.assignment_id = ?');
    params.push(Number(assignment_id));
  }
  if (status === 'completed') {
    conditions.push('t.is_completed = 1');
  } else if (status === 'pending') {
    conditions.push('t.is_completed = 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const tasks = db.prepare(`
    SELECT t.*, a.title AS assignment_title, a.course AS assignment_course
    FROM tasks t
    LEFT JOIN assignments a ON a.id = t.assignment_id
    ${whereClause}
    ORDER BY t.is_completed ASC, t.due_date ASC, t.id DESC
  `).all(...params);

  res.json({ tasks });
});

/**
 * POST /api/tasks
 * Create a new user-entered task (is_demo = 0).
 */
router.post('/', (req, res) => {
  const { title, assignment_id = null, course = '', due_date = '' } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Task title is required.' });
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

  const result = db.prepare(`
    INSERT INTO tasks (assignment_id, title, course, is_completed, due_date, is_demo)
    VALUES (?, ?, ?, 0, ?, 0)
  `).run(linkedAssignmentId, title.trim(), resolvedCourse || 'General Study', due_date);

  const created = db.prepare(`
    SELECT t.*, a.title AS assignment_title, a.course AS assignment_course
    FROM tasks t
    LEFT JOIN assignments a ON a.id = t.assignment_id
    WHERE t.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json({ task: created });
});

/**
 * PATCH /api/tasks/:id
 * Toggle task completion or update title/due date.
 */
router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Task not found.' });
  }

  const nextTitle = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  if (!nextTitle) {
    return res.status(400).json({ error: 'Task title cannot be empty.' });
  }

  const nextCompleted =
    req.body.is_completed !== undefined ? (req.body.is_completed ? 1 : 0) : existing.is_completed;
  const nextCompletedAt =
    nextCompleted === 1
      ? existing.is_completed === 1
        ? existing.completed_at
        : new Date().toISOString().slice(0, 19).replace('T', ' ')
      : null;

  const nextCourse = req.body.course !== undefined ? String(req.body.course).trim() : existing.course;
  const nextDueDate = req.body.due_date !== undefined ? String(req.body.due_date) : existing.due_date;

  db.prepare(`
    UPDATE tasks
    SET title = ?, course = ?, due_date = ?, is_completed = ?, completed_at = ?
    WHERE id = ?
  `).run(nextTitle, nextCourse, nextDueDate, nextCompleted, nextCompletedAt, id);

  const updated = db.prepare(`
    SELECT t.*, a.title AS assignment_title, a.course AS assignment_course
    FROM tasks t
    LEFT JOIN assignments a ON a.id = t.assignment_id
    WHERE t.id = ?
  `).get(id);

  res.json({ task: updated });
});

/**
 * DELETE /api/tasks/:id
 * Delete a task.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Task not found.' });
  }
  res.json({ deleted: true, id });
});

export default router;
