import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeDatabase } from './src/db/database.js';
import assignmentsRouter from './src/routes/assignments.js';
import tasksRouter from './src/routes/tasks.js';
import plannerRouter from './src/routes/planner.js';
import dashboardRouter from './src/routes/dashboard.js';
import aiRouter from './src/routes/ai.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite tables and first-launch sample data
initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/assignments', assignmentsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/planner', plannerRouter);
app.use('/api', dashboardRouter);
app.use('/api/ai', aiRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Fallback to index.html for unknown non-API routes
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`AI Student Productivity Assistant running on http://${HOST}:${PORT}`);
});
