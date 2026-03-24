import { Router, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { authMiddleware } from '../middleware/auth';
import prisma from '../models/db';
import { loadTemplateSlots, normalizeTemplateSlots, runFullPipeline } from '../services/aiCascade';
import { buildManifest, createSignedUrl } from '../services/export';
import {
  buildThumbUrl,
  persistUploadedImage,
  readThumbnailAsBase64,
  resolveOriginalPath,
} from '../services/imageProcessing';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

type BatchMetricsPayload = {
  num_images?: number;
  num_assigned?: number;
  num_sidebar?: number;
  num_enhanced?: number;
  processing_time_ms?: number;
  token_usage_estimate?: number;
  inference_count?: number;
  cost_estimate_usd?: number;
  sidebar?: Array<{
    photo_id: string;
    reason: 'low_confidence' | 'replaced' | 'duplicate' | 'tie_loser';
    top_predictions: Array<{ slot_id: string; confidence_pct: number }>;
  }>;
};

type ImportedJsonPhoto = {
  bestandsnaam: string;
  label: string;
  confidence: number;
  redenering?: string;
};

function getMetricsPayload(metrics: unknown): BatchMetricsPayload {
  if (typeof metrics === 'string') {
    try {
      const parsed = JSON.parse(metrics);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as BatchMetricsPayload;
      }
    } catch {
      return {};
    }
  }

  if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
    return {};
  }

  return metrics as BatchMetricsPayload;
}

function getSidebarPayload(metrics: unknown) {
  const payload = getMetricsPayload(metrics);
  return Array.isArray(payload.sidebar) ? payload.sidebar : [];
}

async function getOwnedBatch(batchId: string, garageId: string) {
  return prisma.batch.findFirst({
    where: { id: batchId, garageId },
    include: {
      template: true,
      processedImages: {
        orderBy: { createdAt: 'asc' },
      },
      assignments: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

function buildSidebarFromAssignments(batch: any) {
  const assignedPhotoIds = new Set(batch.assignments.map((assignment: any) => assignment.photoId));

  return batch.processedImages
    .filter((photo: any) => !assignedPhotoIds.has(photo.id))
    .map((photo: any) => ({
      photo_id: photo.id,
      reason: 'low_confidence' as const,
      top_predictions: [],
    }));
}

function buildJobResultPayload(batch: any) {
  const slots = normalizeTemplateSlots(batch.template.slots);
  const photosById = new Map<string, any>(batch.processedImages.map((photo: any) => [photo.id, photo]));
  const assignmentsBySlot = new Map<string, any[]>();

  for (const assignment of batch.assignments as any[]) {
    if (!assignmentsBySlot.has(assignment.slotId)) {
      assignmentsBySlot.set(assignment.slotId, []);
    }

    assignmentsBySlot.get(assignment.slotId)!.push(assignment);
  }

  const assignedSlots = slots.map((slot) => ({
    slot_index: slot.position,
    slot_id: slot.slot_id,
    slot_name: slot.label,
    images: (assignmentsBySlot.get(slot.slot_id) ?? []).map((assignment: any) => {
      const photo = photosById.get(assignment.photoId);
      return {
        photo_id: assignment.photoId,
        filename: photo?.originalFilename ?? '',
        thumb_url: buildThumbUrl(photo?.thumbPath),
        confidence_pct: assignment.confidencePct,
        is_enhanced: assignment.isEnhancedUsed || photo?.isEnhanced || false,
      };
    }),
  }));

  const sidebarFromMetrics = getSidebarPayload(batch.metrics);
  const assignedPhotoIds = new Set(batch.assignments.map((assignment: any) => assignment.photoId));

  const sidebar = (sidebarFromMetrics.length ? sidebarFromMetrics : batch.processedImages
    .filter((photo: any) => !assignedPhotoIds.has(photo.id))
    .map((photo: any) => ({
      photo_id: photo.id,
      reason: 'low_confidence' as const,
      top_predictions: [],
    }))
  ).map((item: { photo_id: string; top_predictions?: Array<{ slot_id: string; confidence_pct: number }> }) => {
    const photo = photosById.get(item.photo_id);
    return {
      photo_id: item.photo_id,
      filename: photo?.originalFilename ?? '',
      thumb_url: buildThumbUrl(photo?.thumbPath),
      top_predictions: item.top_predictions ?? [],
    };
  });

  return {
    job_id: batch.id,
    assigned_slots: assignedSlots,
    sidebar,
    manifest_url: createSignedUrl(`jobs/${batch.id}/manifest.json`),
  };
}

function buildRetentionExpiry(daysFromNow: number = 14): Date {
  const retentionExpiry = new Date();
  retentionExpiry.setDate(retentionExpiry.getDate() + daysFromNow);
  return retentionExpiry;
}

// POST /jobs/upload
router.post('/upload', authMiddleware, upload.array('files'), async (req: Request, res: Response) => {
  try {
    const { template_id, prefix, enhancement_mode = 'Selective' } = req.body;
    const files = (req.files as Express.Multer.File[]) ?? [];
    const garage = (req as any).garage;

    if (!template_id || !files.length) {
      res.status(400).json({ error: 'template_id and files are required' });
      return;
    }

    const template = await prisma.template.findFirst({
      where: { id: template_id, garageId: garage.garage_id },
      select: { id: true },
    });

    if (!template) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    const batch = await prisma.batch.create({
      data: {
        garageId: garage.garage_id,
        templateId: template_id,
        status: 'uploading',
        prefixName: prefix ?? 'auto',
        imageCount: files.length,
        enhancementMode: enhancement_mode,
        retentionExpiry: buildRetentionExpiry(),
      },
      select: { id: true },
    });

    await Promise.all(files.map(async (file) => {
      const photoId = uuidv4();
      const persistedPaths = await persistUploadedImage({
        garageId: garage.garage_id,
        jobId: batch.id,
        photoId,
        originalFilename: file.originalname,
        buffer: file.buffer,
      });

      await prisma.processedImage.create({
        data: {
          id: photoId,
          batchId: batch.id,
          originalFilename: file.originalname,
          storagePath: persistedPaths.storagePath,
          thumbPath: persistedPaths.thumbPath,
        },
      });
    }));

    res.status(201).json({
      job_id: batch.id,
      status: 'uploading',
      totalFiles: files.length,
    });

    void processJobAsync(batch.id, template_id, enhancement_mode, garage.garage_id).catch((error) => {
      console.error('Background processing error:', error);
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Upload failed' });
  }
});

async function processJobAsync(jobId: string, templateId: string, enhancementMode: string, garageId: string) {
  const batch = await prisma.batch.findFirst({
    where: { id: jobId, garageId },
    include: {
      processedImages: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!batch) return;

  await prisma.batch.update({
    where: { id: batch.id },
    data: { status: 'processing' },
  });

  try {
    const slots = await loadTemplateSlots(templateId, garageId);
    const slotPositions = new Map(slots.map((slot) => [slot.slot_id, slot.position]));

    const pipelinePhotos = await Promise.all(batch.processedImages.map(async (photo: any) => ({
      photo_id: photo.id,
      storage_path: resolveOriginalPath(photo.storagePath),
      thumb_path: photo.thumbPath ?? undefined,
      image_base64: photo.thumbPath ? await readThumbnailAsBase64(photo.thumbPath) : undefined,
      image_mime_type: photo.thumbPath ? 'image/webp' : undefined,
    })));

    const result = await runFullPipeline({
      photos: pipelinePhotos,
      slots,
      apiKey: process.env.AI_API_KEY ?? '',
      provider: 'google',
      enhancementMode: enhancementMode as 'Off' | 'ExportOnly' | 'Selective' | 'All',
    });
    const metricsPayload: BatchMetricsPayload = {
      num_images: result.metrics.num_images ?? batch.processedImages.length,
      num_assigned: result.metrics.num_assigned ?? result.assignments.length,
      num_sidebar: result.metrics.num_sidebar ?? result.sidebar.length,
      num_enhanced: result.metrics.num_enhanced ?? 0,
      processing_time_ms: result.metrics.processing_time_ms ?? 0,
      token_usage_estimate: result.metrics.token_usage_estimate ?? 0,
      inference_count: result.metrics.inference_count ?? 0,
      cost_estimate_usd: result.metrics.cost_estimate_usd ?? 0,
      sidebar: result.sidebar,
    };

    const processedById = new Map(result.processedPhotos.map((photo) => [photo.photo_id, photo]));

    await prisma.$transaction(async (tx: any) => {
      await tx.assignment.deleteMany({ where: { batchId: batch.id } });

      for (const photo of batch.processedImages) {
        const processed = processedById.get(photo.id);
        if (!processed) continue;

        const maxConfidence = Math.max(...Object.values(processed.confidence_scores), 0);
        const assignment = result.assignments.find((item) => item.photo_id === photo.id);

        await tx.processedImage.update({
          where: { id: photo.id },
          data: {
            subCategory: processed.sub_category,
            assignedSlot: assignment ? slotPositions.get(assignment.slot_id) ?? null : null,
            confidenceScore: maxConfidence,
            isEnhanced: processed.is_enhanced,
            enhancedStoragePath: processed.enhanced_storage_path ?? null,
            qualityScore: processed.quality_score,
            phash: processed.phash,
            thumbPath: processed.thumb_path,
          },
        });
      }

      if (result.assignments.length) {
        for (const assignment of result.assignments) {
          await tx.assignment.create({
            data: {
              id: uuidv4(),
              batchId: batch.id,
              slotId: assignment.slot_id,
              photoId: assignment.photo_id,
              assignedBy: assignment.assigned_by,
              confidencePct: assignment.confidence_pct,
              isEnhancedUsed: processedById.get(assignment.photo_id)?.is_enhanced ?? false,
            },
          });
        }
      }

      await tx.batch.update({
        where: { id: batch.id },
        data: {
          status: 'done',
          metrics: JSON.stringify(metricsPayload),
        },
      });
    });
  } catch (err) {
    await prisma.batch.update({
      where: { id: batch.id },
      data: {
        status: 'failed',
        metrics: JSON.stringify({
          error: err instanceof Error ? err.message : 'Unknown processing error',
        }),
      },
    });
    console.error('Processing error:', err);
  }
}

// GET /jobs/:job_id/status
router.get('/:job_id/status', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const batch = await prisma.batch.findFirst({
    where: { id: req.params.job_id, garageId: garage.garage_id },
    select: {
      id: true,
      status: true,
      imageCount: true,
      createdAt: true,
      metrics: true,
    },
  });

  if (!batch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const storedMetrics = getMetricsPayload(batch.metrics);

  const progress = batch.status === 'done' ? 100 :
    batch.status === 'processing' ? 50 :
    batch.status === 'uploading' ? 10 : 0;

  res.json({
    job_id: batch.id,
    status: batch.status,
    progress,
    metrics: {
      num_images: storedMetrics.num_images ?? batch.imageCount ?? 0,
      num_assigned: storedMetrics.num_assigned ?? 0,
      num_sidebar: storedMetrics.num_sidebar ?? 0,
    },
    created_at: batch.createdAt.toISOString(),
  });
});

// GET /jobs/:job_id/result
router.get('/:job_id/result', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const batch = await getOwnedBatch(req.params.job_id, garage.garage_id);

  if (!batch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  res.json(buildJobResultPayload(batch));
});

// POST /jobs/:job_id/import-json
router.post('/:job_id/import-json', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const fotos = req.body?.fotos as ImportedJsonPhoto[] | undefined;

  if (!Array.isArray(fotos) || fotos.length === 0) {
    res.status(400).json({ error: 'fotos array is required' });
    return;
  }

  const batch = await getOwnedBatch(req.params.job_id, garage.garage_id);
  if (!batch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const slots = normalizeTemplateSlots(batch.template.slots);
  const warnings: string[] = [];

  await prisma.$transaction(async (tx: any) => {
    for (const item of fotos) {
      const photo = await tx.processedImage.findFirst({
        where: {
          batchId: req.params.job_id,
          originalFilename: item.bestandsnaam,
          batch: { garageId: garage.garage_id },
        },
      });

      if (!photo) {
        warnings.push(item.bestandsnaam);
        continue;
      }

      const slot = slots.find((candidate) => candidate.slot_id === item.label);
      if (!slot) {
        warnings.push(item.bestandsnaam);
        continue;
      }

      const previousAssignment = await tx.assignment.findFirst({
        where: { batchId: req.params.job_id, slotId: slot.slot_id },
      });

      await tx.assignment.deleteMany({
        where: { batchId: req.params.job_id, slotId: slot.slot_id },
      });

      await tx.assignment.create({
        data: {
          id: randomUUID(),
          batchId: req.params.job_id,
          slotId: slot.slot_id,
          photoId: photo.id,
          confidencePct: item.confidence * 100,
          assignedBy: 'json_import',
          isEnhancedUsed: false,
        },
      });

      await tx.processedImage.update({
        where: { id: photo.id },
        data: { assignedSlot: slot.position },
      });

      if (previousAssignment && previousAssignment.photoId !== photo.id) {
        await tx.processedImage.update({
          where: { id: previousAssignment.photoId },
          data: { assignedSlot: null },
        });
      }

      await tx.feedbackLog.create({
        data: {
          batchId: req.params.job_id,
          photoId: photo.id,
          originalScore: 0,
          correctedSlot: slot.position,
          userReason: item.redenering ?? 'json_import',
        },
      });
    }
  });

  const updatedBatch = await getOwnedBatch(req.params.job_id, garage.garage_id);
  if (!updatedBatch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const sidebar = buildSidebarFromAssignments(updatedBatch);
  const metricsPayload: BatchMetricsPayload = {
    num_images: updatedBatch.processedImages.length,
    num_assigned: updatedBatch.assignments.length,
    num_sidebar: sidebar.length,
    num_enhanced: updatedBatch.processedImages.filter((photo: any) => photo.isEnhanced).length,
    processing_time_ms: 0,
    token_usage_estimate: 0,
    inference_count: 0,
    cost_estimate_usd: 0,
    sidebar,
  };

  await prisma.batch.update({
    where: { id: req.params.job_id },
    data: {
      status: 'done',
      metrics: JSON.stringify(metricsPayload),
    },
  });

  const resultBatch = await getOwnedBatch(req.params.job_id, garage.garage_id);
  if (!resultBatch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  res.json({
    result: buildJobResultPayload(resultBatch),
    warnings,
  });
});

// POST /jobs/:job_id/slot/:slot_id/assign
router.post('/:job_id/slot/:slot_id/assign', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const { photo_id, user_id, feedback_text } = req.body;
  const { job_id, slot_id } = req.params;

  if (!photo_id) {
    res.status(400).json({ error: 'photo_id is required' });
    return;
  }

  const batch = await getOwnedBatch(job_id, garage.garage_id);
  if (!batch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const photo = batch.processedImages.find((item: any) => item.id === photo_id);
  if (!photo) {
    res.status(404).json({ error: 'Photo not found in this job' });
    return;
  }

  const slots = normalizeTemplateSlots(batch.template.slots);
  const slot = slots.find((item) => item.slot_id === slot_id);
  if (!slot) {
    res.status(404).json({ error: 'Slot not found' });
    return;
  }

  const currentSidebar = getSidebarPayload(batch.metrics).filter((item) => item.photo_id !== photo_id);
  const previousAssignment = batch.assignments.find((assignment: any) => assignment.slotId === slot_id);

  if (previousAssignment && previousAssignment.photoId !== photo_id) {
    currentSidebar.unshift({
      photo_id: previousAssignment.photoId,
      reason: 'replaced',
      top_predictions: [{ slot_id, confidence_pct: previousAssignment.confidencePct }],
    });
  }

  await prisma.$transaction(async (tx: any) => {
    await tx.assignment.deleteMany({
      where: { batchId: job_id, slotId: slot_id },
    });

    await tx.assignment.create({
      data: {
        batchId: job_id,
        slotId: slot_id,
        photoId: photo_id,
        assignedBy: 'user',
        confidencePct: 100,
        isEnhancedUsed: photo.isEnhanced,
      },
    });

    await tx.processedImage.update({
      where: { id: photo_id },
      data: { assignedSlot: slot.position },
    });

    if (previousAssignment && previousAssignment.photoId !== photo_id) {
      await tx.processedImage.update({
        where: { id: previousAssignment.photoId },
        data: { assignedSlot: null },
      });
    }

    if (feedback_text || user_id) {
      await tx.feedbackLog.create({
        data: {
          batchId: job_id,
          photoId: photo_id,
          originalScore: photo.confidenceScore ?? 0,
          correctedSlot: slot.position,
          userReason: feedback_text ?? null,
          userId: user_id ?? null,
        },
      });
    }

    await tx.batch.update({
      where: { id: job_id },
      data: {
        metrics: JSON.stringify({
          ...getMetricsPayload(batch.metrics),
          sidebar: currentSidebar,
        }),
      },
    });
  });

  res.json({
    success: true,
    updated_assignment: {
      slot_id,
      photo_id,
      assigned_by: 'user',
    },
  });
});

// POST /jobs/:job_id/export
router.post('/:job_id/export', authMiddleware, async (req: Request, res: Response) => {
  const garage = (req as any).garage;
  const { prefix = 'auto', rename_pattern, include_enhanced = true } = req.body;
  const batch = await getOwnedBatch(req.params.job_id, garage.garage_id);

  if (!batch) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const slots = normalizeTemplateSlots(batch.template.slots);
  const slotPositions = new Map(slots.map((slot) => [slot.slot_id, slot.position]));
  const photosById = new Map<string, any>(batch.processedImages.map((photo: any) => [photo.id, photo]));

  const exportFiles = batch.assignments.map((assignment: any) => {
    const photo = photosById.get(assignment.photoId);
    return {
      slot_index: slotPositions.get(assignment.slotId) ?? 0,
      slot_id: assignment.slotId,
      photo_id: assignment.photoId,
      original_filename: photo?.originalFilename ?? '',
      storage_path: photo?.storagePath ?? '',
      enhanced_storage_path: photo?.enhancedStoragePath ?? undefined,
      confidence_pct: assignment.confidencePct,
      is_enhanced: photo?.isEnhanced ?? false,
      use_enhanced: include_enhanced,
    };
  }).sort((a: { slot_index: number }, b: { slot_index: number }) => a.slot_index - b.slot_index);

  buildManifest(
    batch.id,
    prefix,
    batch.templateId,
    exportFiles,
    {
      job_id: batch.id,
      prefix,
      rename_pattern,
      include_enhanced,
      template_id: batch.templateId,
    }
  );

  res.json({
    zip_url: createSignedUrl(`exports/${batch.id}.zip`),
    manifest_url: createSignedUrl(`exports/${batch.id}/manifest.json`),
    expires_in_seconds: 3600,
  });
});

export default router;

export async function cleanupExpiredBatches(): Promise<void> {
  try {
    const expired = await prisma.batch.findMany({
      where: { retentionExpiry: { lt: new Date() } },
      select: { id: true, garageId: true }
    });

    for (const batch of expired) {
      await prisma.feedbackLog.deleteMany({ where: { batchId: batch.id } });
      const photos = await prisma.processedImage.findMany({
        where: { batchId: batch.id },
        select: { id: true }
      });
      const photoIds = photos.map(p => p.id);
      await prisma.embedding.deleteMany({ where: { photoId: { in: photoIds } } });
      await prisma.assignment.deleteMany({ where: { batchId: batch.id } });
      await prisma.processedImage.deleteMany({ where: { batchId: batch.id } });
      await prisma.batch.delete({ where: { id: batch.id } });

      const dir = path.resolve(
        process.cwd(), 'storage', batch.garageId, 'batches', batch.id
      );
      await fs.rm(dir, { recursive: true, force: true });
    }
  } catch (err) {
    console.error('cleanupExpiredBatches failed:', err);
  }
}
