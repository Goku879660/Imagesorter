export type SubCategory = 'Exterior' | 'Interior' | 'Engine' | 'Wheels' | 'Dashboard' | 'Trunk' | 'Documents' | 'Other';
export type EnhancementMode = 'Off' | 'ExportOnly' | 'Selective' | 'All';
export type BatchStatus = 'uploading' | 'processing' | 'done' | 'failed';

export interface SlotDefinition {
  slot_id: string;
  position: number;
  label: string;
  sub_category: SubCategory;
  ai_prompt: string;
  thumbnail_url?: string;
  threshold_pct: number;
  max_images: number;
  image_weight: number;
  text_weight: number;
}

export interface Template {
  id: string;
  garage_id: string;
  name: string;
  slots: SlotDefinition[];
  is_active: boolean;
  created_at: string;
}

export interface AssignedImage {
  photo_id: string;
  filename: string;
  thumb_url: string;
  confidence_pct: number;
  is_enhanced: boolean;
}

export interface AssignedSlot {
  slot_index: number;
  slot_id: string;
  slot_name: string;
  images: AssignedImage[];
}

export interface SidebarPhoto {
  photo_id: string;
  filename: string;
  thumb_url: string;
  top_predictions: Array<{ slot_id: string; confidence_pct: number }>;
}

export interface JobResult {
  job_id: string;
  assigned_slots: AssignedSlot[];
  sidebar: SidebarPhoto[];
  manifest_url: string;
}

export interface JobStatus {
  job_id: string;
  status: BatchStatus;
  progress: number;
  metrics: {
    num_images: number;
    num_assigned: number;
    num_sidebar: number;
  };
  created_at: string;
}

export interface UndoAction {
  type: 'assign' | 'move';
  from_slot_id?: string;
  to_slot_id: string;
  photo_id: string;
  previous_photo_id?: string;
}
