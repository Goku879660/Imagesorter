import { Template, JobResult } from '../types';
import { v4 as uuidv4 } from '../utils/uuid';

export const MOCK_TEMPLATE: Template = {
  id: 'tpl-demo-001',
  garage_id: 'garage-demo-001',
  name: 'Standaard 12-foto set',
  is_active: true,
  created_at: new Date().toISOString(),
  slots: [
    { slot_id: 's01', position: 1, label: '3/4 voorkant links', sub_category: 'Exterior', ai_prompt: 'Volledige auto, 45° vanaf linker koplamp, geen open deuren, hele auto zichtbaar.', threshold_pct: 90, max_images: 1, image_weight: 70, text_weight: 30 },
    { slot_id: 's02', position: 2, label: '3/4 achterkant rechts', sub_category: 'Exterior', ai_prompt: 'Volledige auto, 45° vanaf rechter achterlamp, heel voertuig zichtbaar.', threshold_pct: 90, max_images: 1, image_weight: 70, text_weight: 30 },
    { slot_id: 's03', position: 3, label: 'Zijkant links', sub_category: 'Exterior', ai_prompt: 'Rechts zijaanzicht, volledig in beeld, horizontale lijn.', threshold_pct: 85, max_images: 1, image_weight: 70, text_weight: 30 },
    { slot_id: 's04', position: 4, label: 'Zijkant rechts', sub_category: 'Exterior', ai_prompt: 'Links zijaanzicht, volledig in beeld, horizontale lijn.', threshold_pct: 85, max_images: 1, image_weight: 70, text_weight: 30 },
    { slot_id: 's05', position: 5, label: 'Voorkant recht', sub_category: 'Exterior', ai_prompt: 'Frontaal recht op de auto, symmetrisch, koplamp-tot-koplamp.', threshold_pct: 90, max_images: 1, image_weight: 70, text_weight: 30 },
    { slot_id: 's06', position: 6, label: 'Achterkant recht', sub_category: 'Exterior', ai_prompt: 'Achterkant recht op, nummerbord zichtbaar, achterlichten symmetrisch.', threshold_pct: 90, max_images: 1, image_weight: 70, text_weight: 30 },
    { slot_id: 's07', position: 7, label: 'Dashboard', sub_category: 'Dashboard', ai_prompt: 'Stuurwiel, instrumentenpaneel, middenconsole zichtbaar, geen mensen.', threshold_pct: 88, max_images: 1, image_weight: 60, text_weight: 40 },
    { slot_id: 's08', position: 8, label: 'Interieur achterbank', sub_category: 'Interior', ai_prompt: 'Achterbank volledig zichtbaar, vlekkenvrij, vanuit vooraan gefotografeerd.', threshold_pct: 85, max_images: 1, image_weight: 60, text_weight: 40 },
    { slot_id: 's09', position: 9, label: 'Motorruimte', sub_category: 'Engine', ai_prompt: 'Motorkap open, motorruimte volledig zichtbaar, geen vloeistofproblemen.', threshold_pct: 88, max_images: 1, image_weight: 65, text_weight: 35 },
    { slot_id: 's10', position: 10, label: 'Velgen detail', sub_category: 'Wheels', ai_prompt: 'Close-up van één wiel, velg volledig zichtbaar, schoon.', threshold_pct: 85, max_images: 2, image_weight: 70, text_weight: 30 },
    { slot_id: 's11', position: 11, label: 'Kofferbak', sub_category: 'Trunk', ai_prompt: 'Kofferbak open, binnenste volledig zichtbaar, spare wheel area zichtbaar.', threshold_pct: 85, max_images: 1, image_weight: 60, text_weight: 40 },
    { slot_id: 's12', position: 12, label: 'Extra exterieur', sub_category: 'Exterior', ai_prompt: 'Aanvullende exterieur foto naar keuze, geen duplicaten van andere posities.', threshold_pct: 80, max_images: 3, image_weight: 70, text_weight: 30 },
  ],
};

function makeThumb(color: string, label: string): string {
  // Generate SVG data URL as placeholder thumbnail
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150">
    <rect width="200" height="150" fill="${color}" rx="4"/>
    <text x="100" y="75" font-family="sans-serif" font-size="11" fill="white" text-anchor="middle" dominant-baseline="middle" opacity="0.8">${label}</text>
  </svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

const COLORS = ['#1e3a5f','#2d4a1e','#4a1e1e','#1e4a4a','#3a1e4a','#4a3a1e','#1e2d4a','#2d1e3a','#3a2d1e','#1e3a2d','#4a1e3a','#2d3a1e'];
const FILENAMES = ['IMG_4821.jpg','IMG_4822.jpg','IMG_4823.jpg','IMG_4824.jpg','IMG_4825.jpg','IMG_4826.jpg','IMG_4827.jpg','IMG_4828.jpg','IMG_4829.jpg','IMG_4830.jpg','IMG_4831.jpg','IMG_4832.jpg'];

export function generateMockJobResult(template: Template): JobResult {
  const slotCount = template.slots.length;
  const assignedCount = Math.floor(slotCount * 0.75);

  const assigned_slots = template.slots.slice(0, assignedCount).map((slot, i) => ({
    slot_index: slot.position,
    slot_id: slot.slot_id,
    slot_name: slot.label,
    images: [{
      photo_id: `photo-${i}`,
      filename: FILENAMES[i % FILENAMES.length],
      thumb_url: makeThumb(COLORS[i % COLORS.length], slot.label),
      confidence_pct: 85 + Math.random() * 13,
      is_enhanced: false,
    }],
  }));

  // Add empty slots
  const empty_slots = template.slots.slice(assignedCount).map((slot) => ({
    slot_index: slot.position,
    slot_id: slot.slot_id,
    slot_name: slot.label,
    images: [],
  }));

  const sidebar = Array.from({ length: 8 }, (_, i) => ({
    photo_id: `sidebar-photo-${i}`,
    filename: `IMG_${4840 + i}.jpg`,
    thumb_url: makeThumb(COLORS[(i + 5) % COLORS.length], `Sidebar ${i + 1}`),
    top_predictions: [
      { slot_id: template.slots[i % slotCount]?.slot_id ?? 's01', confidence_pct: 72 + Math.random() * 15 },
      { slot_id: template.slots[(i + 1) % slotCount]?.slot_id ?? 's02', confidence_pct: 55 + Math.random() * 15 },
    ],
  }));

  return {
    job_id: 'job-demo-001',
    assigned_slots: [...assigned_slots, ...empty_slots],
    sidebar,
    manifest_url: '#',
  };
}
