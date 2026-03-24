export interface SlotDefinition {
  slot_id: string;
  position: number;
  label: string;
  sub_category: 'Exterior' | 'Interior' | 'Engine' | 'Wheels' | 'Dashboard' | 'Trunk' | 'Documents' | 'Other';
  ai_prompt: string;
  thumbnail_url?: string;
  threshold_pct: number; // 80-99, default 90
  max_images: number;
  image_weight: number; // 0-100
  text_weight: number;  // 0-100 (image_weight + text_weight = 100)
}

export interface PhotoPrediction {
  slot_id: string;
  confidence_pct: number;
}

export interface PhotoCandidate {
  photo_id: string;
  filename: string;
  storage_path: string;
  thumb_url: string;
  sub_category: string;
  confidence_scores: Map<string, number>; // slot_id -> score
  quality_score: number;
  phash: string;
  cluster_id?: string;
  top_predictions: PhotoPrediction[];
}

export interface SlotAssignment {
  slot_id: string;
  photo_id: string;
  confidence_pct: number;
  assigned_by: 'system' | 'user';
}

export interface AssignmentResult {
  assignments: SlotAssignment[];
  sidebar: Array<{
    photo_id: string;
    reason: 'low_confidence' | 'replaced' | 'duplicate' | 'tie_loser';
    top_predictions: PhotoPrediction[];
  }>;
}

export interface BatchMetrics {
  num_images: number;
  num_assigned: number;
  num_sidebar: number;
  num_enhanced: number;
  processing_time_ms: number;
  token_usage_estimate: number;
  inference_count: number;
  cost_estimate_usd: number;
}

export type EnhancementMode = 'Off' | 'ExportOnly' | 'Selective' | 'All';
export type SubCategory = 'Exterior' | 'Interior' | 'Engine' | 'Wheels' | 'Dashboard' | 'Trunk' | 'Documents' | 'Other';
export type AIProvider = 'google' | 'openai' | 'anthropic';
export type BatchStatus = 'uploading' | 'processing' | 'done' | 'failed';
