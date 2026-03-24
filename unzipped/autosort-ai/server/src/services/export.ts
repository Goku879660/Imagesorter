/**
 * AutoSort AI — Export Service
 * Creates ZIP with renamed files + manifest.json
 */

import * as path from 'path';
import { SlotDefinition } from '../types';

export interface ExportFile {
  slot_index: number;
  slot_id: string;
  photo_id: string;
  original_filename: string;
  storage_path: string;
  enhanced_storage_path?: string;
  confidence_pct: number;
  is_enhanced: boolean;
  use_enhanced: boolean;
}

export interface ExportOptions {
  job_id: string;
  prefix: string;
  rename_pattern: string; // default: {prefix}_{slotIndex:02d}.jpg
  include_enhanced: boolean;
  template_id: string;
}

/**
 * Build the renamed export filename
 * Pattern: {prefix}_{slotIndex:02d}.jpg  (slotIndex 1-based, zero-padded to 2 digits)
 */
export function buildExportFilename(prefix: string, slotIndex: number, pattern?: string): string {
  if (pattern) {
    return pattern
      .replace('{prefix}', prefix)
      .replace(/\{slotIndex:0(\d+)d\}/, (_, digits) =>
        String(slotIndex).padStart(parseInt(digits), '0')
      );
  }
  return `${prefix}_${String(slotIndex).padStart(2, '0')}.jpg`;
}

export interface ManifestFile {
  slot_index: number;
  slot_id: string;
  exported_name: string;
  original_filename: string;
  confidence_pct: number;
  is_enhanced: boolean;
  enhanced_path: string | null;
}

export interface Manifest {
  job_id: string;
  prefix: string;
  template_id: string;
  exported_at: string;
  files: ManifestFile[];
  notes?: string;
}

export function buildManifest(
  jobId: string,
  prefix: string,
  templateId: string,
  files: ExportFile[],
  options: ExportOptions
): Manifest {
  return {
    job_id: jobId,
    prefix,
    template_id: templateId,
    exported_at: new Date().toISOString(),
    files: files.map(f => ({
      slot_index: f.slot_index,
      slot_id: f.slot_id,
      exported_name: buildExportFilename(prefix, f.slot_index, options.rename_pattern),
      original_filename: f.original_filename,
      confidence_pct: f.confidence_pct,
      is_enhanced: f.use_enhanced && f.is_enhanced,
      enhanced_path: f.use_enhanced ? (f.enhanced_storage_path ?? null) : null,
    })),
  };
}

/**
 * Stub: create a signed URL for a ZIP download
 * In production: use AWS S3 presigned URLs or equivalent
 */
export function createSignedUrl(
  resourcePath: string,
  expiresInSeconds: number = 3600
): string {
  const expiry = Date.now() + expiresInSeconds * 1000;
  // STUB: return a mock signed URL
  return `https://storage.example.com/${resourcePath}?expires=${expiry}&signature=stub`;
}
