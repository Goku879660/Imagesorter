import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import * as path from 'path';

import { authMiddleware as authenticate } from './middleware/auth';
import jobsRouter, { cleanupExpiredBatches } from './routes/jobs';
import templatesRouter from './routes/templates';
import analyticsRouter from './routes/analytics';
import authRouter from './routes/auth';

dotenv.config();

const app = express();
const PORT = process.env.PORT ?? 3001;
const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
const REQUEST_BODY_LIMIT = process.env.REQUEST_BODY_LIMIT ?? '200mb';

// Security
app.use(cors({
  origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: REQUEST_BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: REQUEST_BODY_LIMIT }));
app.get('/thumbs/:garageId/:jobId/:filename', authenticate, (req, res) => {
  const { garageId, jobId, filename } = req.params;
  if (garageId !== (req as any).garage.garage_id) {
    return res.status(403).json({ error: 'Toegang geweigerd' });
  }
  const filePath = path.resolve(
    process.cwd(), 'storage', garageId, 'batches', jobId, 'thumbs', filename
  );
  res.sendFile(filePath);
});

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 100,
});
app.use('/api', limiter);

// Routes
app.use('/api/auth', authRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/analytics', analyticsRouter);

app.get('/health', (_, res) => res.json({ ok: true, version: '1.0.0' }));

cleanupExpiredBatches();
setInterval(cleanupExpiredBatches, 6 * 60 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`AutoSort AI server running on port ${PORT}`);
});

export default app;
