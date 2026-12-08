# StudyFlow AI — Student Productivity Assistant

A beginner-friendly, full-stack college productivity web application built with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express, and SQLite (`node:sqlite`)**.

## Features

1. **Student Dashboard**: Real-time summary cards, AI daily focus banner, upcoming deadlines, today's study schedule, per-course completion progress, and a 7-day study activity chart.
2. **Assignment Management**: Full Create, Read, Update, Delete (CRUD) with search, status/priority filtering, sorting, and subtask counts.
3. **Deadline Reminders**: Live urgency buckets (**Overdue**, **Due Within 24 Hours**, **Due Within 3 Days**, **Upcoming This Week**) plus optional browser notifications.
4. **Daily Study Planner**: Time-blocked daily study schedule linked to assignments, plus a built-in **Pomodoro Focus Timer** (25m / 5m / 15m).
5. **Task Completion Tracker**: Checkable study subtasks linked to courses/assignments with live overall and per-subject completion progress.
6. **Hybrid AI Study Advisor**:
   - **Built-in Rule-Based Smart Engine** (works immediately with zero API keys): Ranks active work by deadline urgency, priority, and estimated hours, and suggests study blocks you can add to your planner in one click.
   - **Optional Google Gemini Integration**: Set `GEMINI_API_KEY` in `.env` to enrich recommendations with Gemini (automatically falls back to the built-in engine if unavailable).
7. **Clear Demo vs. Personal Data**: Pre-loaded sample items are tagged `Sample`, while your own entries are tagged `Personal`. You can clear or restore sample data anytime from the sidebar without affecting your personal records.

## How to Run Locally

1. Install dependencies (if not already installed):
   ```bash
   npm install
   ```
2. *(Optional)* Copy `.env.example` to `.env` and add your `GEMINI_API_KEY` if you want Gemini-powered study tips.
3. Start the server:
   ```bash
   npm start
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.
