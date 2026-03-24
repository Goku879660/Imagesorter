import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';

const router = Router();

// GET /analytics/template/:template_id
router.get('/template/:template_id', authMiddleware, (req: Request, res: Response) => {
  // STUB: return mock per-slot stats
  // In production: query DB for aggregated stats per slot
  const mockStats = Array.from({ length: 10 }, (_, i) => ({
    slot_index: i + 1,
    slot_id: `slot-${i + 1}`,
    slot_label: `Positie ${i + 1}`,
    total_assignments: Math.floor(Math.random() * 100),
    auto_placed_pct: 60 + Math.random() * 35,
    avg_confidence: 85 + Math.random() * 12,
    overrides_count: Math.floor(Math.random() * 10),
    avg_quality_score: 0.5 + Math.random() * 0.45,
  }));

  res.json({
    template_id: req.params.template_id,
    stats: mockStats,
  });
});

export default router;
