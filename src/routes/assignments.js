import express from 'express';
import { db } from '../db/database.js';

const router = express.Router();

const VALID_PRIORITIES = new Set(['High', 'Medium', 'Low']);
const VALID_STATUSES = new Set(['To Do', 'In Progress', 'Completed']);

/**
 * GET /api/assignments
 * List all assignments with optional filters (status, priority, course) and task progress counts.
 */
router.get('/', (req, res) => {
  const { status, priority, course, sort } = req.query;

  const conditions = [];
  const params = [];

  if (status && status !== 'All' && VALID_STATUSES.has(status)) {
    conditions.push('a.status = ?');
    params.push(status);
  }
  if (priority && priority !== 'All' && VALID_PRIORITIES.has(priority)) {
    conditions.push('a.priority = ?');
    params.push(priority);
  }
  if (course && course !== 'All') {
    conditions.push('a.course = ?');
    params.push(course);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  let orderBy = 'ORDER BY a.due_date ASC, a.id DESC';
  if (sort === 'priority') {
    orderBy = `ORDER BY CASE a.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, a.due_date ASC`;
  } else if (sort === 'newest') {
    orderBy = 'ORDER BY a.created_at DESC, a.id DESC';
  }

  const sql = `
    SELECT
      a.*,
      COUNT(t.id) AS task_total,
      COALESCE(SUM(CASE WHEN t.is_completed = 1 THEN 1 ELSE 0 END), 0) AS task_done
    FROM assignments a
    LEFT JOIN tasks t ON t.assignment_id = a.id
    ${whereClause}
    GROUP BY a.id
    ${orderBy}
  `;

  const assignments = db.prepare(sql).all(...params);
  res.json({ assignments });
});

/**
 * POST /api/assignments
 * Create a new user-entered assignment (is_demo = 0).
 */
router.post('/', (req, res) => {
  const {
    title,
    course,
    due_date,
    priority = 'Medium',
    estimated_hours = 2,
    status = 'To Do',
    notes = ''
  } = req.body;

  if (!title || !title.trim() || !course || !course.trim() || !due_date) {
    return res.status(400).json({ error: 'Title, course, and due date are required.' });
  }

  const safePriority = VALID_PRIORITIES.has(priority) ? priority : 'Medium';
  const safeStatus = VALID_STATUSES.has(status) ? status : 'To Do';
  const safeHours = Number.isFinite(Number(estimated_hours)) && Number(estimated_hours) > 0
    ? Number(estimated_hours)
    : 2;

  const result = db.prepare(`
    INSERT INTO assignments (title, course, due_date, priority, estimated_hours, status, notes, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0)
  `).run(title.trim(), course.trim(), due_date, safePriority, safeHours, safeStatus, notes.trim());

  const created = db.prepare('SELECT * FROM assignments WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ assignment: created });
});

/**
 * PUT /api/assignments/:id
 * Update an assignment's fields or status.
 */
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Assignment not found.' });
  }

  const {
    title = existing.title,
    course = existing.course,
    due_date = existing.due_date,
    priority = existing.priority,
    estimated_hours = existing.estimated_hours,
    status = existing.status,
    notes = existing.notes
  } = req.body;

  if (!title.trim() || !course.trim() || !due_date) {
    return res.status(400).json({ error: 'Title, course, and due date cannot be empty.' });
  }

  const safePriority = VALID_PRIORITIES.has(priority) ? priority : existing.priority;
  const safeStatus = VALID_STATUSES.has(status) ? status : existing.status;
  const safeHours = Number.isFinite(Number(estimated_hours)) && Number(estimated_hours) > 0
    ? Number(estimated_hours)
    : existing.estimated_hours;

  db.prepare(`
    UPDATE assignments
    SET title = ?, course = ?, due_date = ?, priority = ?, estimated_hours = ?, status = ?, notes = ?
    WHERE id = ?
  `).run(title.trim(), course.trim(), due_date, safePriority, safeHours, safeStatus, String(notes).trim(), id);

  const updated = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
  res.json({ assignment: updated });
});

/**
 * DELETE /api/assignments/:id
 * Delete an assignment.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM assignments WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Assignment not found.' });
  }
  res.json({ deleted: true, id });
});

export default router;
