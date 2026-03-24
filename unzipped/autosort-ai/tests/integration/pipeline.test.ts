/**
 * AutoSort AI — Integration Tests
 * Tests the full upload → process → export scenario using the pipeline stubs.
 */

import {
  runFullPipeline,
  computeQualityScore,
  detectDuplicates,
  greedyAssign,
  selectForEnhancement,
} from '../../server/src/services/aiCascade';
import { buildManifest, buildExportFilename } from '../../server/src/services/export';
import { SlotDefinition } from '../../server/src/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSlot(pos: number, subCat: string, thresh = 90): SlotDefinition {
  return {
    slot_id: `slot-${pos}`,
    position: pos,
    label: `Positie ${pos}`,
    sub_category: subCat as any,
    ai_prompt: `Test prompt for position ${pos}`,
    threshold_pct: thresh,
    max_images: 1,
    image_weight: 70,
    text_weight: 30,
  };
}

// ─── Integration: full pipeline stub run ──────────────────────────────────────

describe('Integration — upload → process → export', () => {
  const slots = [
    makeSlot(1, 'Exterior', 90),
    makeSlot(2, 'Exterior', 90),
    makeSlot(3, 'Interior', 85),
    makeSlot(4, 'Engine', 88),
    makeSlot(5, 'Wheels', 85),
  ];

  const photos = Array.from({ length: 8 }, (_, i) => ({
    photo_id: `photo-${i + 1}`,
    storage_path: `/uploads/img_${i + 1}.jpg`,
    image_base64: undefined,
  }));

  test('pipeline runs without error and returns assignments + sidebar', async () => {
    const result = await runFullPipeline({
      photos,
      slots,
      apiKey: '',
      provider: 'google',
      enhancementMode: 'Off',
    });

    expect(result).toBeDefined();
    expect(Array.isArray(result.assignments)).toBe(true);
    expect(Array.isArray(result.sidebar)).toBe(true);
    expect(Array.isArray(result.processedPhotos)).toBe(true);
    expect(result.processedPhotos.length).toBe(photos.length);
  });

  test('every assigned photo appears in exactly one slot', async () => {
    const result = await runFullPipeline({
      photos,
      slots,
      apiKey: '',
      provider: 'google',
      enhancementMode: 'Off',
    });

    const assignedIds = result.assignments.map(a => a.photo_id);
    const uniqueIds = new Set(assignedIds);
    expect(uniqueIds.size).toBe(assignedIds.length); // no duplicates across slots
  });

  test('sidebar photos are not in assignments', async () => {
    const result = await runFullPipeline({
      photos,
      slots,
      apiKey: '',
      provider: 'google',
      enhancementMode: 'Off',
    });

    const assignedIds = new Set(result.assignments.map(a => a.photo_id));
    const sidebarIds = result.sidebar.map(s => s.photo_id);

    for (const sid of sidebarIds) {
      expect(assignedIds.has(sid)).toBe(false);
    }
  });

  test('metrics are populated', async () => {
    const result = await runFullPipeline({
      photos,
      slots,
      apiKey: '',
      provider: 'google',
      enhancementMode: 'Selective',
    });

    expect(result.metrics.num_images).toBe(photos.length);
    expect(result.metrics.num_assigned).toBe(result.assignments.length);
    expect(result.metrics.processing_time_ms).toBeGreaterThanOrEqual(0);
  });

  test('Off mode: no photos are enhanced', async () => {
    const result = await runFullPipeline({
      photos,
      slots,
      apiKey: '',
      provider: 'google',
      enhancementMode: 'Off',
    });

    const enhanced = result.processedPhotos.filter(p => p.is_enhanced);
    expect(enhanced.length).toBe(0);
  });
});

// ─── Integration: export manifest ─────────────────────────────────────────────

describe('Integration — export manifest correctness', () => {
  test('manifest contains correct file count and naming', () => {
    const jobId = 'test-job-001';
    const prefix = 'Tesla_Model_3';
    const templateId = 'tpl-001';

    const exportFiles = Array.from({ length: 5 }, (_, i) => ({
      slot_index: i + 1,
      slot_id: `slot-${i + 1}`,
      photo_id: `photo-${i + 1}`,
      original_filename: `IMG_${4820 + i}.jpg`,
      storage_path: `/uploads/img_${i + 1}.jpg`,
      confidence_pct: 90 + i * 0.5,
      is_enhanced: false,
      use_enhanced: false,
    }));

    const manifest = buildManifest(jobId, prefix, templateId, exportFiles, {
      job_id: jobId,
      prefix,
      rename_pattern: '{prefix}_{slotIndex:02d}.jpg',
      include_enhanced: false,
      template_id: templateId,
    });

    expect(manifest.job_id).toBe(jobId);
    expect(manifest.prefix).toBe(prefix);
    expect(manifest.files.length).toBe(5);
    expect(manifest.files[0].exported_name).toBe('Tesla_Model_3_01.jpg');
    expect(manifest.files[4].exported_name).toBe('Tesla_Model_3_05.jpg');
    expect(manifest.exported_at).toBeDefined();
  });

  test('manifest slot indices start at 1 (not 0)', () => {
    expect(buildExportFilename('Auto', 1)).toBe('Auto_01.jpg');
    expect(buildExportFilename('Auto', 10)).toBe('Auto_10.jpg');
  });
});

// ─── Integration: duplicate + greedy combined ─────────────────────────────────

describe('Integration — duplicate detection feeds into greedy assignment', () => {
  test('only the best duplicate is eligible for slot assignment', () => {
    const slots = [makeSlot(1, 'Exterior', 85)];

    const clusterPhotos = [
      { photo_id: 'dup-a', phash: 'aabbccdd', quality_score: 0.6, confidence_scores: new Map([['slot-1', 92.0]]) },
      { photo_id: 'dup-b', phash: 'aabbccde', quality_score: 0.8, confidence_scores: new Map([['slot-1', 91.0]]) },
      { photo_id: 'dup-c', phash: 'aabbccdf', quality_score: 0.5, confidence_scores: new Map([['slot-1', 93.0]]) },
    ];

    const { clusters, keepPerCluster } = detectDuplicates(clusterPhotos);

    // dup-b has highest quality (0.8)
    const clusterId = clusters.get('dup-a')!;
    expect(keepPerCluster.get(clusterId)).toBe('dup-b');

    const greedyPhotos = clusterPhotos.map(p => ({
      photo_id: p.photo_id,
      sub_category: 'Exterior',
      confidence_scores: p.confidence_scores,
      quality_score: p.quality_score,
      cluster_id: clusters.get(p.photo_id),
    }));

    const { assignments, sidebar } = greedyAssign(slots, greedyPhotos, keepPerCluster);

    // Only dup-b can be assigned (others are duplicate losers)
    expect(assignments.length).toBe(1);
    expect(assignments[0].photo_id).toBe('dup-b');
    expect(sidebar.some(s => s.photo_id === 'dup-a')).toBe(true);
    expect(sidebar.some(s => s.photo_id === 'dup-c')).toBe(true);
  });
});
