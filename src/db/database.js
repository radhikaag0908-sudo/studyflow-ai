import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultDbPath = path.resolve(__dirname, '../../data/study_assistant.db');
const dbPath = process.env.DB_PATH && process.env.DB_PATH.trim()
  ? path.resolve(process.env.DB_PATH.trim())
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');

/**
 * Initialize SQLite schema and seed realistic demo records on first run.
 */
export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      course TEXT NOT NULL,
      due_date TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High', 'Medium', 'Low')),
      estimated_hours REAL NOT NULL DEFAULT 2,
      status TEXT NOT NULL DEFAULT 'To Do' CHECK (status IN ('To Do', 'In Progress', 'Completed')),
      notes TEXT DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER REFERENCES assignments(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      course TEXT DEFAULT '',
      is_completed INTEGER NOT NULL DEFAULT 0,
      due_date TEXT DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS study_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER REFERENCES assignments(id) ON DELETE SET NULL,
      plan_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      title TEXT NOT NULL,
      course TEXT DEFAULT '',
      is_completed INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const seeded = db.prepare("SELECT value FROM app_meta WHERE key = 'demo_seeded'").get();
  if (!seeded) {
    seedDemoData();
    db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('demo_seeded', '1')").run();
  }
}

/**
 * Format a Date object shifted by dayOffset into local YYYY-MM-DD.
 */
function getRelativeDate(dayOffset) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format a Date object shifted by dayOffset and fixed hour/minute into YYYY-MM-DDTHH:MM.
 */
function getRelativeDateTime(dayOffset, hour = 23, minute = 59) {
  const datePart = getRelativeDate(dayOffset);
  const h = String(hour).padStart(2, '0');
  const m = String(minute).padStart(2, '0');
  return `${datePart}T${h}:${m}`;
}

/**
 * Insert realistic sample college assignments, tasks, and daily study blocks.
 * Every demo record is tagged with is_demo = 1 so users can distinguish and clear them cleanly.
 */
export function seedDemoData() {
  const existingDemoCount = db
    .prepare('SELECT COUNT(*) AS count FROM assignments WHERE is_demo = 1')
    .get().count;

  if (existingDemoCount > 0) {
    return;
  }

  const insertAssignment = db.prepare(`
    INSERT INTO assignments (title, course, due_date, priority, estimated_hours, status, notes, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const insertTask = db.prepare(`
    INSERT INTO tasks (assignment_id, title, course, is_completed, due_date, is_demo, completed_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  const insertBlock = db.prepare(`
    INSERT INTO study_blocks (assignment_id, plan_date, start_time, duration_minutes, title, course, is_completed, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  db.exec('BEGIN TRANSACTION;');
  try {
    const a1 = insertAssignment.run(
      'Binary Search Tree Lab Report',
      'CS 201 - Data Structures',
      getRelativeDateTime(-1, 23, 59),
      'High',
      3.5,
      'In Progress',
      'Finish complexity analysis table and attach test screenshots.'
    ).lastInsertRowid;

    const a2 = insertAssignment.run(
      'Linear Algebra Problem Set 4',
      'MATH 220 - Linear Algebra',
      getRelativeDateTime(1, 17, 0),
      'High',
      4.0,
      'To Do',
      'Focus on eigenvalues, eigenvectors, and diagonalization proofs.'
    ).lastInsertRowid;

    const a3 = insertAssignment.run(
      'Database Normalization Case Study',
      'CS 310 - Database Systems',
      getRelativeDateTime(2, 23, 59),
      'Medium',
      3.0,
      'In Progress',
      'Convert ERD to 3NF tables and write sample SQL joins.'
    ).lastInsertRowid;

    const a4 = insertAssignment.run(
      'Ethics in AI Literature Review',
      'HUM 105 - Tech & Society',
      getRelativeDateTime(5, 18, 0),
      'Medium',
      2.5,
      'To Do',
      'Summarize 3 peer-reviewed papers on algorithmic fairness.'
    ).lastInsertRowid;

    const a5 = insertAssignment.run(
      'Operating Systems Process Scheduling Quiz Prep',
      'CS 330 - Operating Systems',
      getRelativeDateTime(-3, 14, 0),
      'Low',
      2.0,
      'Completed',
      'Reviewed FCFS, SJF, and Round Robin scheduling charts.'
    ).lastInsertRowid;

    const today = getRelativeDate(0);
    const tomorrow = getRelativeDate(1);
    const yesterday = getRelativeDate(-1);

    // Sample tasks linked to assignments & standalone
    insertTask.run(a1, 'Implement delete() edge cases in BST', 'CS 201 - Data Structures', 1, today, `${yesterday} 16:30:00`);
    insertTask.run(a1, 'Write Big-O time complexity comparison', 'CS 201 - Data Structures', 0, today, null);
    insertTask.run(a2, 'Solve Questions 1-4 (Characteristic Polynomials)', 'MATH 220 - Linear Algebra', 0, today, null);
    insertTask.run(a2, 'Verify matrix diagonalization examples', 'MATH 220 - Linear Algebra', 0, tomorrow, null);
    insertTask.run(a3, 'Draw 3NF schema diagram', 'CS 310 - Database Systems', 1, yesterday, `${yesterday} 19:00:00`);
    insertTask.run(a3, 'Write SQL test queries for normalization report', 'CS 310 - Database Systems', 0, tomorrow, null);
    insertTask.run(a5, 'Complete OS scheduling practice worksheet', 'CS 330 - Operating Systems', 1, yesterday, `${yesterday} 11:00:00`);
    insertTask.run(null, 'Organize lecture slides for Week 10', 'General Study', 1, today, `${today} 09:30:00`);

    // Sample study blocks for today and tomorrow
    insertBlock.run(a1, today, '09:00', 60, 'Finish BST complexity analysis & submit lab', 'CS 201 - Data Structures', 1);
    insertBlock.run(a2, today, '19:30', 75, 'Eigenvalues & Problem Set 4 deep work', 'MATH 220 - Linear Algebra', 0);
    insertBlock.run(a3, today, '21:00', 45, 'Draft SQL join queries for Case Study', 'CS 310 - Database Systems', 0);
    insertBlock.run(a4, tomorrow, '10:00', 60, 'Annotate 2 AI ethics journal articles', 'HUM 105 - Tech & Society', 0);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

/**
 * Remove only demo records while keeping all user-created records intact.
 */
export function clearDemoData() {
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('DELETE FROM study_blocks WHERE is_demo = 1').run();
    db.prepare('DELETE FROM tasks WHERE is_demo = 1').run();
    db.prepare('DELETE FROM assignments WHERE is_demo = 1').run();
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
