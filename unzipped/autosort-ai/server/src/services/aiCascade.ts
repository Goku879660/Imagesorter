/**
 * AutoSort AI — AI Cascade Service
 * Pipeline: Preprocess → Sub-classify → Embeddings → Matching → Greedy Assignment → Sidebar → Enhancement
 */

import { AssignmentResult, SlotAssignment, SlotDefinition, SubCategory, BatchMetrics } from '../types';

// ─── STEP 0: PREPROCESSING ────────────────────────────────────────────────────

export interface PreprocessResult {
  thumb_path: string;
  quality_score: number;
  phash: string;
}

/**
 * Deterministic quality score: 0.5*sharpness + 0.3*exposure + 0.2*resolution (all normalized 0..1)
 */
export function computeQualityScore(
  normalizedSharpness: number,
  normalizedExposure: number,
  normalizedResolution: number
): number {
  return (
    0.5 * normalizedSharpness +
    0.3 * normalizedExposure +
    0.2 * normalizedResolution
  );
}

/**
 * Stub: preprocess a single image file
 * In production: use sharp for EXIF fix, thumbnail, quality metrics, pHash
 */
export async function preprocessImage(filePath: string): Promise<PreprocessResult> {
  // STUB — replace with real sharp implementation
  return {
    thumb_path: filePath.replace(/(\.\w+)$/, '_thumb$1'),
    quality_score: computeQualityScore(
      Math.random(),  // sharpness
      Math.random(),  // exposure
      Math.random()   // resolution
    ),
    phash: Math.random().toString(16).slice(2, 18), // stub pHash
  };
}

// ─── STEP 1: SUB-CLASSIFICATION ───────────────────────────────────────────────

const SUB_CATEGORIES: SubCategory[] = [
  'Exterior', 'Interior', 'Engine', 'Wheels', 'Dashboard', 'Trunk', 'Documents', 'Other'
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function normalizeTemplateSlots(rawSlots: unknown): SlotDefinition[] {
  if (typeof rawSlots === 'string') {
    try {
      rawSlots = JSON.parse(rawSlots);
    } catch {
      throw new Error('Template slots payload is invalid');
    }
  }

  if (!Array.isArray(rawSlots)) {
    throw new Error('Template slots payload is invalid');
  }

  return rawSlots.map((rawSlot, index) => {
    if (!isRecord(rawSlot)) {
      throw new Error(`Template slot ${index + 1} is invalid`);
    }

    const subCategory = rawSlot.sub_category;
    const normalizedSubCategory =
      typeof subCategory === 'string' && SUB_CATEGORIES.includes(subCategory as SubCategory)
        ? (subCategory as SubCategory)
        : 'Other';

    return {
      slot_id: typeof rawSlot.slot_id === 'string' ? rawSlot.slot_id : '',
      position: toNumber(rawSlot.position, index + 1),
      label: typeof rawSlot.label === 'string' ? rawSlot.label : `Positie ${index + 1}`,
      sub_category: normalizedSubCategory,
      ai_prompt: typeof rawSlot.ai_prompt === 'string' ? rawSlot.ai_prompt : '',
      thumbnail_url: typeof rawSlot.thumbnail_url === 'string' ? rawSlot.thumbnail_url : undefined,
      threshold_pct: toNumber(rawSlot.threshold_pct, 90),
      max_images: toNumber(rawSlot.max_images, 1),
      image_weight: toNumber(rawSlot.image_weight, 70),
      text_weight: toNumber(rawSlot.text_weight, 30),
    };
  }).sort((a, b) => a.position - b.position);
}

export async function loadTemplateSlots(templateId: string, garageId: string): Promise<SlotDefinition[]> {
  const { default: prisma } = await import('../models/db');
  const template = await prisma.template.findFirst({
    where: { id: templateId, garageId },
    select: { slots: true },
  });

  if (!template) {
    throw new Error('Template not found');
  }

  return normalizeTemplateSlots(template.slots);
}

/**
 * Sub-classify using Gemini Flash or GPT-4o-mini.
 * Returns exactly one SubCategory string.
 */
export async function subClassifyImage(
  imageBase64: string,
  apiKey: string,
  provider: 'google' | 'openai' | 'anthropic' = 'google',
  mimeType: string = 'image/jpeg'
): Promise<SubCategory> {
  const prompt = `You are a car photography classifier. Look at this car photo and classify it into EXACTLY one of these categories: ${SUB_CATEGORIES.join(', ')}. Respond with ONLY the category name, nothing else.`;

  if (provider === 'google') {
    return await callGeminiFlash(imageBase64, prompt, apiKey, mimeType);
  } else if (provider === 'openai') {
    return await callGPT4oMini(imageBase64, prompt, apiKey, mimeType);
  }
  // Fallback stub
  return stubSubClassify();
}

async function callGeminiFlash(
  imageBase64: string,
  prompt: string,
  apiKey: string,
  mimeType: string
): Promise<SubCategory> {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: imageBase64 } }
            ]
          }],
          generationConfig: { maxOutputTokens: 20, temperature: 0 }
        })
      }
    );
    const data = await response.json() as any;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? 'Other';
    return (SUB_CATEGORIES.includes(text as SubCategory) ? text : 'Other') as SubCategory;
  } catch {
    return stubSubClassify();
  }
}

async function callGPT4oMini(
  imageBase64: string,
  prompt: string,
  apiKey: string,
  mimeType: string
): Promise<SubCategory> {
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 20,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
          ]
        }]
      })
    });
    const data = await response.json() as any;
    const text = data.choices?.[0]?.message?.content?.trim() ?? 'Other';
    return (SUB_CATEGORIES.includes(text as SubCategory) ? text : 'Other') as SubCategory;
  } catch {
    return stubSubClassify();
  }
}

function stubSubClassify(): SubCategory {
  return SUB_CATEGORIES[Math.floor(Math.random() * SUB_CATEGORIES.length)];
}

// ─── STEP 2: SLOT VECTOR CONSTRUCTION ─────────────────────────────────────────

export type EmbeddingVector = number[];

/**
 * Compute a mock/stub embedding vector of dimension 512.
 * Replace with real OpenCLIP or similar embedding model.
 */
export function computeTextEmbedding(text: string): EmbeddingVector {
  // STUB: deterministic pseudo-embedding based on text hash
  const hash = Array.from(text).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return Array.from({ length: 512 }, (_, i) => Math.sin(hash + i) * 0.5 + 0.5);
}

export function computeImageEmbedding(imageBase64: string): EmbeddingVector {
  // STUB: deterministic pseudo-embedding
  const hash = imageBase64.slice(0, 100).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return Array.from({ length: 512 }, (_, i) => Math.cos(hash + i) * 0.5 + 0.5);
}

/**
 * Normalize a vector to unit length
 */
export function normalizeVector(v: EmbeddingVector): EmbeddingVector {
  const mag = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  if (mag === 0) return v;
  return v.map(x => x / mag);
}

/**
 * Weighted mean of two vectors
 */
export function weightedMean(v1: EmbeddingVector, w1: number, v2: EmbeddingVector, w2: number): EmbeddingVector {
  const total = w1 + w2;
  return v1.map((x, i) => (x * w1 + v2[i] * w2) / total);
}

/**
 * Compute slot vector from slot definition
 */
export function computeSlotVector(slot: SlotDefinition): EmbeddingVector {
  const textEmb = computeTextEmbedding(slot.ai_prompt);
  // For MVP: no exemplar images, use text embedding only weighted
  const imageEmb = Array(512).fill(0); // zero vector if no exemplar images
  const combined = weightedMean(imageEmb, slot.image_weight, textEmb, slot.text_weight);
  return normalizeVector(combined);
}

// ─── STEP 3: COSINE SIMILARITY & CONFIDENCE MAPPING ──────────────────────────

/**
 * Cosine similarity between two vectors: result in [-1, 1]
 */
export function cosineSimilarity(a: EmbeddingVector, b: EmbeddingVector): number {
  const dot = a.reduce((sum, x, i) => sum + x * b[i], 0);
  const magA = Math.sqrt(a.reduce((sum, x) => sum + x * x, 0));
  const magB = Math.sqrt(b.reduce((sum, x) => sum + x * x, 0));
  if (magA === 0 || magB === 0) return 0;
  return dot / (magA * magB);
}

/**
 * Map cosine similarity [-1, 1] to confidence percentage [0, 100]
 * EXACT formula: confidence_pct = (sim + 1) / 2 * 100
 */
export function simToConfidence(sim: number): number {
  return ((sim + 1) / 2) * 100;
}

// ─── STEP 4: DUPLICATE DETECTION ─────────────────────────────────────────────

/**
 * Compute Hamming distance between two hex pHash strings
 */
export function hammingDistance(hash1: string, hash2: string): number {
  let dist = 0;
  const len = Math.min(hash1.length, hash2.length);
  for (let i = 0; i < len; i++) {
    const b1 = parseInt(hash1[i], 16);
    const b2 = parseInt(hash2[i], 16);
    let xor = b1 ^ b2;
    while (xor) { dist += xor & 1; xor >>= 1; }
  }
  return dist;
}

export interface ClusteredPhoto {
  photo_id: string;
  phash: string;
  quality_score: number;
  confidence_scores: Map<string, number>;
  cluster_id?: string;
}

/**
 * Cluster photos by pHash Hamming distance ≤ 5
 * Returns map of photo_id -> cluster_id, and which photo_id to keep per cluster
 */
export function detectDuplicates(photos: ClusteredPhoto[]): {
  clusters: Map<string, string>;      // photo_id -> cluster_id
  keepPerCluster: Map<string, string>; // cluster_id -> photo_id to keep
} {
  const clusters = new Map<string, string>();
  const clusterGroups = new Map<string, string[]>(); // cluster_id -> photo_ids

  let nextClusterId = 0;

  for (let i = 0; i < photos.length; i++) {
    if (clusters.has(photos[i].photo_id)) continue;

    const newClusterId = `cluster_${nextClusterId++}`;
    clusters.set(photos[i].photo_id, newClusterId);
    const group = [photos[i].photo_id];

    for (let j = i + 1; j < photos.length; j++) {
      if (clusters.has(photos[j].photo_id)) continue;
      const dist = hammingDistance(photos[i].phash, photos[j].phash);
      if (dist <= 5) {
        clusters.set(photos[j].photo_id, newClusterId);
        group.push(photos[j].photo_id);
      }
    }

    clusterGroups.set(newClusterId, group);
  }

  // For each cluster, choose the photo to keep: highest quality_score; tie → highest confidence
  const keepPerCluster = new Map<string, string>();
  for (const [clusterId, group] of clusterGroups.entries()) {
    if (group.length === 1) {
      keepPerCluster.set(clusterId, group[0]);
      continue;
    }

    let best = photos.find(p => p.photo_id === group[0])!;
    for (const pid of group.slice(1)) {
      const candidate = photos.find(p => p.photo_id === pid)!;
      if (candidate.quality_score > best.quality_score) {
        best = candidate;
      } else if (candidate.quality_score === best.quality_score) {
        // Tie: pick highest confidence across all slots
        const bestMaxConf = Math.max(...Array.from(best.confidence_scores.values()), 0);
        const candidateMaxConf = Math.max(...Array.from(candidate.confidence_scores.values()), 0);
        if (candidateMaxConf > bestMaxConf) best = candidate;
      }
    }
    keepPerCluster.set(clusterId, best.photo_id);
  }

  return { clusters, keepPerCluster };
}

// ─── STEP 5: GREEDY ASSIGNMENT ALGORITHM ──────────────────────────────────────

export interface GreedyPhoto {
  photo_id: string;
  sub_category: string;
  confidence_scores: Map<string, number>; // slot_id -> confidence_pct
  quality_score: number;
  cluster_id?: string;
}

/**
 * Greedy assignment with replacement rules.
 * Returns { assignments, sidebar }
 *
 * Rules:
 * - Iterate slots in position order
 * - candidates = photos in pool with confidence >= slot.threshold_pct
 * - chosen = argmax confidence; tie (exact equality) → lexicographic photo_id; losers → sidebar
 * - After initial pass, apply replacement: new candidate beats occupant by >= 1.0 percentage point
 * - Repeat replacements until stable
 * - Tie within 1%: higher numeric score wins; other → sidebar
 */
export function greedyAssign(
  slots: SlotDefinition[],
  photos: GreedyPhoto[],
  duplicateKeepMap: Map<string, string> // cluster_id -> photo_id to keep
): AssignmentResult {
  const assignments = new Map<string, SlotAssignment>(); // slot_id -> assignment
  const sidebarSet = new Set<string>(); // photo_ids in sidebar
  const pool = new Set<string>(photos.map(p => p.photo_id));

  // Remove duplicate losers from pool immediately → sidebar
  for (const photo of photos) {
    if (photo.cluster_id) {
      const keepId = duplicateKeepMap.get(photo.cluster_id);
      if (keepId && keepId !== photo.photo_id) {
        pool.delete(photo.photo_id);
        sidebarSet.add(photo.photo_id);
      }
    }
  }

  const getPhoto = (id: string) => photos.find(p => p.photo_id === id)!;

  // Sort slots by position ascending
  const sortedSlots = [...slots].sort((a, b) => a.position - b.position);

  // Initial greedy pass
  for (const slot of sortedSlots) {
    const candidates = Array.from(pool)
      .map(pid => ({ photo_id: pid, photo: getPhoto(pid) }))
      .filter(({ photo }) =>
        photo &&
        photo.sub_category === slot.sub_category &&
        (photo.confidence_scores.get(slot.slot_id) ?? 0) >= slot.threshold_pct
      );

    if (candidates.length === 0) continue;

    // Sort: highest confidence first; exact ties → lexicographic photo_id ascending
    candidates.sort((a, b) => {
      const confA = a.photo.confidence_scores.get(slot.slot_id) ?? 0;
      const confB = b.photo.confidence_scores.get(slot.slot_id) ?? 0;
      if (confB !== confA) return confB - confA;
      return a.photo_id.localeCompare(b.photo_id);
    });

    const chosen = candidates[0];
    const chosenConf = chosen.photo.confidence_scores.get(slot.slot_id) ?? 0;

    assignments.set(slot.slot_id, {
      slot_id: slot.slot_id,
      photo_id: chosen.photo_id,
      confidence_pct: chosenConf,
      assigned_by: 'system'
    });
    pool.delete(chosen.photo_id);

    // Non-chosen candidates → sidebar
    for (const c of candidates.slice(1)) {
      const cConf = c.photo.confidence_scores.get(slot.slot_id) ?? 0;
      const diff = chosenConf - cConf;
      // Tie within 1%: loser to sidebar
      if (diff < 1.0) {
        pool.delete(c.photo_id);
        sidebarSet.add(c.photo_id);
      }
      // else: leave in pool for potential replacement pass
    }
  }

  // Replacement pass — iterate until stable
  let changed = true;
  while (changed) {
    changed = false;

    for (const slot of sortedSlots) {
      const current = assignments.get(slot.slot_id);
      if (!current) continue;

      const currentConf = current.confidence_pct;

      // Find best candidate in pool that beats current by >= 1.0 percentage point
      let bestCandidate: { photo_id: string; conf: number } | null = null;

      for (const pid of pool) {
        const photo = getPhoto(pid);
        if (!photo || photo.sub_category !== slot.sub_category) continue;
        const conf = photo.confidence_scores.get(slot.slot_id) ?? 0;
        if (conf >= slot.threshold_pct && conf >= currentConf + 1.0) {
          if (!bestCandidate || conf > bestCandidate.conf) {
            bestCandidate = { photo_id: pid, conf };
          }
        }
      }

      if (bestCandidate) {
        // Replace: evict current occupant → pool (not sidebar yet)
        pool.add(current.photo_id);
        pool.delete(bestCandidate.photo_id);

        assignments.set(slot.slot_id, {
          slot_id: slot.slot_id,
          photo_id: bestCandidate.photo_id,
          confidence_pct: bestCandidate.conf,
          assigned_by: 'system'
        });

        changed = true;
      }
    }
  }

  // All remaining pool photos → sidebar
  for (const pid of pool) {
    sidebarSet.add(pid);
  }

  // Build result
  const assignmentsList = Array.from(assignments.values());

  const assignedIds = new Set(assignmentsList.map(a => a.photo_id));

  const sidebarList = Array.from(sidebarSet)
    .filter(pid => !assignedIds.has(pid))
    .map(pid => {
      const photo = getPhoto(pid);
      const topPredictions = Array.from(photo?.confidence_scores.entries() ?? [])
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([slot_id, confidence_pct]) => ({ slot_id, confidence_pct }));
      return {
        photo_id: pid,
        reason: 'low_confidence' as const,
        top_predictions: topPredictions
      };
    })
    .sort((a, b) => {
      const aMax = Math.max(...a.top_predictions.map(p => p.confidence_pct), 0);
      const bMax = Math.max(...b.top_predictions.map(p => p.confidence_pct), 0);
      return bMax - aMax;
    });

  return { assignments: assignmentsList, sidebar: sidebarList };
}

// ─── STEP 7: ENHANCEMENT ──────────────────────────────────────────────────────

export const DEFAULT_QUALITY_THRESHOLD = 0.6;
export const DEFAULT_ENHANCEMENT_CAP = 14;

export interface EnhancementCandidate {
  photo_id: string;
  storage_path: string;
  confidence_pct: number;
  quality_score: number;
  threshold_pct: number;
}

/**
 * Determine which photos to enhance based on mode
 */
export function selectForEnhancement(
  candidates: EnhancementCandidate[],
  mode: 'Off' | 'ExportOnly' | 'Selective' | 'All',
  qualityThreshold: number = DEFAULT_QUALITY_THRESHOLD,
  cap: number = DEFAULT_ENHANCEMENT_CAP
): string[] {
  if (mode === 'Off' || mode === 'ExportOnly') return [];

  let toEnhance: string[];

  if (mode === 'All') {
    toEnhance = candidates.map(c => c.photo_id);
  } else {
    // Selective: enhance where confidence < threshold OR quality < qualityThreshold
    toEnhance = candidates
      .filter(c => c.confidence_pct < c.threshold_pct || c.quality_score < qualityThreshold)
      .map(c => c.photo_id);
  }

  return toEnhance.slice(0, cap);
}

/**
 * Stub: enhance a single image via Gemini Image Restorer
 * Returns enhanced storage path
 */
export async function enhanceImage(
  storagePath: string,
  apiKey: string
): Promise<string> {
  // STUB — integrate Gemini Image API here
  return storagePath.replace(/(\.\w+)$/, '_enhanced$1');
}

// ─── FULL PIPELINE ORCHESTRATOR ───────────────────────────────────────────────

export interface PipelineInput {
  photos: Array<{
    photo_id: string;
    storage_path: string;
    thumb_path?: string;
    image_base64?: string;
    image_mime_type?: string;
  }>;
  slots: SlotDefinition[];
  apiKey: string;
  provider: 'google' | 'openai' | 'anthropic';
  enhancementMode: 'Off' | 'ExportOnly' | 'Selective' | 'All';
}

export interface PipelineOutput {
  assignments: SlotAssignment[];
  sidebar: AssignmentResult['sidebar'];
  processedPhotos: Array<{
    photo_id: string;
    sub_category: SubCategory;
    quality_score: number;
    phash: string;
    thumb_path: string;
    confidence_scores: Record<string, number>;
    is_enhanced: boolean;
    enhanced_storage_path?: string;
  }>;
  metrics: Partial<BatchMetrics>;
}

export async function runFullPipeline(input: PipelineInput): Promise<PipelineOutput> {
  const startTime = Date.now();
  let inferenceCount = 0;
  let tokenUsage = 0;

  // Pre-compute slot vectors
  const slotVectors = new Map<string, EmbeddingVector>();
  for (const slot of input.slots) {
    slotVectors.set(slot.slot_id, computeSlotVector(slot));
  }

  const processedPhotos: PipelineOutput['processedPhotos'] = [];
  const greedyPhotos: GreedyPhoto[] = [];
  const clusterPhotos: ClusteredPhoto[] = [];

  for (const photo of input.photos) {
    // Step 0: Preprocess
    const pre = await preprocessImage(photo.storage_path);

    // Step 1: Sub-classify
    const subCat = await subClassifyImage(
      photo.image_base64 ?? '',
      input.apiKey,
      input.provider,
      photo.image_mime_type ?? 'image/jpeg'
    );
    inferenceCount++;
    tokenUsage += 200; // estimate

    // Step 3: Photo embedding
    const photoEmb = normalizeVector(
      photo.image_base64 ? computeImageEmbedding(photo.image_base64) : computeTextEmbedding(photo.photo_id)
    );

    // Compute confidence scores against candidate slots (same sub_category)
    const confidenceScores = new Map<string, number>();
    const candidateSlots = input.slots.filter(s => s.sub_category === subCat);

    for (const slot of candidateSlots) {
      const slotVec = slotVectors.get(slot.slot_id)!;
      const sim = cosineSimilarity(photoEmb, slotVec);
      const conf = simToConfidence(sim);
      confidenceScores.set(slot.slot_id, conf);
    }

    // Top-K predictions
    const topPredictions = Array.from(confidenceScores.entries())
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([slot_id, confidence_pct]) => ({ slot_id, confidence_pct }));

    processedPhotos.push({
      photo_id: photo.photo_id,
      sub_category: subCat,
      quality_score: pre.quality_score,
      phash: pre.phash,
      thumb_path: photo.thumb_path ?? pre.thumb_path,
      confidence_scores: Object.fromEntries(confidenceScores),
      is_enhanced: false,
    });

    greedyPhotos.push({
      photo_id: photo.photo_id,
      sub_category: subCat,
      confidence_scores: confidenceScores,
      quality_score: pre.quality_score,
    });

    clusterPhotos.push({
      photo_id: photo.photo_id,
      phash: pre.phash,
      quality_score: pre.quality_score,
      confidence_scores: confidenceScores,
    });
  }

  // Step 4: Duplicate detection
  const { clusters, keepPerCluster } = detectDuplicates(clusterPhotos);
  for (const gp of greedyPhotos) {
    gp.cluster_id = clusters.get(gp.photo_id);
  }

  // Step 5: Greedy assignment
  const { assignments, sidebar } = greedyAssign(input.slots, greedyPhotos, keepPerCluster);

  // Step 7: Enhancement
  const assignedPhotoIds = new Set(assignments.map(a => a.photo_id));
  if (input.enhancementMode !== 'Off' && input.enhancementMode !== 'ExportOnly') {
    const enhanceCandidates = processedPhotos
      .filter(p => assignedPhotoIds.has(p.photo_id))
      .map(p => {
        const assignment = assignments.find(a => a.photo_id === p.photo_id)!;
        const slot = input.slots.find(s => s.slot_id === assignment.slot_id)!;
        return {
          photo_id: p.photo_id,
          storage_path: p.photo_id, // use photo_id as path key
          confidence_pct: assignment.confidence_pct,
          quality_score: p.quality_score,
          threshold_pct: slot?.threshold_pct ?? 90,
        };
      });

    const toEnhance = selectForEnhancement(enhanceCandidates, input.enhancementMode);

    for (const pid of toEnhance) {
      const photo = processedPhotos.find(p => p.photo_id === pid);
      if (photo) {
        const enhancedPath = await enhanceImage(photo.photo_id, input.apiKey);
        photo.is_enhanced = true;
        photo.enhanced_storage_path = enhancedPath;
      }
    }
  }

  const processingTime = Date.now() - startTime;

  return {
    assignments,
    sidebar,
    processedPhotos,
    metrics: {
      num_images: input.photos.length,
      num_assigned: assignments.length,
      num_sidebar: sidebar.length,
      num_enhanced: processedPhotos.filter(p => p.is_enhanced).length,
      processing_time_ms: processingTime,
      token_usage_estimate: tokenUsage,
      inference_count: inferenceCount,
      cost_estimate_usd: inferenceCount * 0.00015, // approximate
    }
  };
}
