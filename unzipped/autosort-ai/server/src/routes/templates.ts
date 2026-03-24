import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { authMiddleware } from '../middleware/auth';
import prisma from '../models/db';
import { normalizeTemplateSlots } from '../services/aiCascade';
import { SlotDefinition } from '../types';

const router = Router();

function toTemplateResponse(template: {
  id: string;
  garageId: string;
  name: string;
  slots: unknown;
  isActive: boolean;
  createdAt: Date;
}) {
  return {
    id: template.id,
    garage_id: template.garageId,
    name: template.name,
    slots: normalizeTemplateSlots(template.slots),
    is_active: template.isActive,
    created_at: template.createdAt.toISOString(),
  };
}

function validateSlots(slots: SlotDefinition[]) {
  for (const slot of slots) {
    if (slot.image_weight + slot.text_weight !== 100) {
      throw new Error(`Slot ${slot.label}: image_weight + text_weight must equal 100`);
    }

    if (slot.threshold_pct < 80 || slot.threshold_pct > 99) {
      throw new Error(`Slot ${slot.label}: threshold_pct must be between 80 and 99`);
    }
  }
}

// GET /templates
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const requestedGarageId = typeof req.query.garage_id === 'string' ? req.query.garage_id : undefined;

  if (requestedGarageId && requestedGarageId !== garage.garage_id) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    const templates = await prisma.template.findMany({
      where: { garageId: garage.garage_id },
      orderBy: { createdAt: 'desc' },
    });

    res.json(templates.map(toTemplateResponse));
  } catch (error) {
    console.error('Fetch templates error:', error);
    res.status(500).json({ error: 'Failed to fetch templates' });
  }
});

// POST /templates
router.post('/', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const { name, slots, is_active } = req.body;

  if (!name || !Array.isArray(slots)) {
    res.status(400).json({ error: 'name and slots (array) are required' });
    return;
  }

  try {
    const normalizedSlots = normalizeTemplateSlots(
      slots.map((slot: Partial<SlotDefinition>, index: number) => ({
        slot_id: slot.slot_id ?? uuidv4(),
        position: slot.position ?? index + 1,
        label: slot.label ?? `Positie ${index + 1}`,
        sub_category: slot.sub_category ?? 'Exterior',
        ai_prompt: slot.ai_prompt ?? '',
        thumbnail_url: slot.thumbnail_url ?? null,
        threshold_pct: slot.threshold_pct ?? 90,
        max_images: slot.max_images ?? 1,
        image_weight: slot.image_weight ?? 70,
        text_weight: slot.text_weight ?? 30,
      }))
    );

    validateSlots(normalizedSlots);

    const template = await prisma.template.create({
      data: {
        garageId: garage.garage_id,
        name,
        slots: JSON.stringify(normalizedSlots),
        isActive: is_active ?? true,
      },
    });

    exportTemplateSnapshot(toTemplateResponse(template));

    res.status(201).json({ template_id: template.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create template';
    res.status(400).json({ error: message });
  }
});

// PUT /templates/:id
router.put('/:id', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;

  try {
    const existingTemplate = await prisma.template.findFirst({
      where: { id: req.params.id, garageId: garage.garage_id },
    });

    if (!existingTemplate) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    const nextName = typeof req.body.name === 'string' ? req.body.name : existingTemplate.name;
    const nextIsActive = typeof req.body.is_active === 'boolean' ? req.body.is_active : existingTemplate.isActive;
    const nextSlots = req.body.slots
      ? normalizeTemplateSlots(req.body.slots)
      : normalizeTemplateSlots(existingTemplate.slots);

    validateSlots(nextSlots);

    const updatedTemplate = await prisma.template.update({
      where: { id: req.params.id },
      data: {
        name: nextName,
        slots: JSON.stringify(nextSlots),
        isActive: nextIsActive,
      },
    });

    const responsePayload = toTemplateResponse(updatedTemplate);
    exportTemplateSnapshot(responsePayload);

    res.json({ success: true, template: responsePayload });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update template';
    res.status(400).json({ error: message });
  }
});

// DELETE /templates/:id
router.delete('/:id', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;

  try {
    const existingTemplate = await prisma.template.findFirst({
      where: { id: req.params.id, garageId: garage.garage_id },
    });

    if (!existingTemplate) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    await prisma.template.delete({
      where: { id: req.params.id },
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Delete template error:', error);
    res.status(500).json({ error: 'Failed to delete template' });
  }
});

function exportTemplateSnapshot(template: unknown): void {
  try {
    const dir = path.join(__dirname, '../../template-snapshots');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = `${(template as { id: string }).id}_${Date.now()}.json`;
    fs.writeFileSync(path.join(dir, filename), JSON.stringify(template, null, 2));
  } catch (err) {
    console.error('Failed to export template snapshot:', err);
  }
}

export default router;
