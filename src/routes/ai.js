import express from 'express';
import { generateStudySuggestions, getAiEngineStatus } from '../services/aiAdvisor.js';

const router = express.Router();

/**
 * GET /api/ai/status
 * Report whether Gemini API is configured or running in rule-based mode.
 */
router.get('/status', (req, res) => {
  res.json(getAiEngineStatus());
});

/**
 * POST /api/ai/suggestions
 * Generate personalized study suggestions based on live SQLite records and optional prompt.
 */
router.post('/suggestions', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
  const suggestions = await generateStudySuggestions(prompt);
  res.json(suggestions);
});

export default router;
