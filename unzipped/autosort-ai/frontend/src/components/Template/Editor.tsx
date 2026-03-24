import React, { useEffect, useRef, useState } from 'react';
import {
  DndContext, DragEndEvent, PointerSensor, useSensor, useSensors
} from '@dnd-kit/core';
import {
  SortableContext, verticalListSortingStrategy,
  useSortable, arrayMove
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical, Plus, Trash2, Save, Download, ChevronDown, ChevronUp, Info, ImagePlus, X, FolderOpen
} from 'lucide-react';
import clsx from 'clsx';
import { v4 } from '../../utils/uuid';
import { SlotDefinition, SubCategory, Template } from '../../types';
import { useAppStore } from '../../stores/appStore';
import { MOCK_TEMPLATE } from '../../utils/mockData';

const SUB_CATEGORIES: SubCategory[] = ['Exterior', 'Interior', 'Engine', 'Wheels', 'Dashboard', 'Trunk', 'Documents', 'Other'];
const THUMB_MAX_DIMENSION = 384;
const THUMB_QUALITY = 0.6;
const SAVE_THUMB_MAX_DIMENSION = 256;
const SAVE_THUMB_QUALITY = 0.45;

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Thumbnail kon niet worden ingelezen.'));
    image.src = dataUrl;
  });
}

async function fileToCompressedThumbnail(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }

      reject(new Error('Thumbnail kon niet worden ingelezen.'));
    };
    reader.onerror = () => reject(new Error('Thumbnail kon niet worden ingelezen.'));
    reader.readAsDataURL(file);
  });

  const image = await loadImageFromDataUrl(rawDataUrl);
  const ratio = Math.min(
    1,
    THUMB_MAX_DIMENSION / Math.max(image.width, 1),
    THUMB_MAX_DIMENSION / Math.max(image.height, 1)
  );
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Thumbnail kon niet worden verwerkt.');
  }

  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/webp', THUMB_QUALITY);
}

async function compressThumbnailDataUrl(
  dataUrl: string,
  maxDimension: number,
  quality: number
): Promise<string> {
  const image = await loadImageFromDataUrl(dataUrl);
  const ratio = Math.min(
    1,
    maxDimension / Math.max(image.width, 1),
    maxDimension / Math.max(image.height, 1)
  );
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Thumbnail kon niet worden verwerkt.');
  }

  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/webp', quality);
}

async function prepareSlotsForSave(slots: SlotDefinition[]): Promise<SlotDefinition[]> {
  const preparedSlots: SlotDefinition[] = [];

  for (const slot of slots) {
    if (!slot.thumbnail_url || !slot.thumbnail_url.startsWith('data:image/')) {
      preparedSlots.push(slot);
      continue;
    }

    const compressedThumbnail = await compressThumbnailDataUrl(
      slot.thumbnail_url,
      SAVE_THUMB_MAX_DIMENSION,
      SAVE_THUMB_QUALITY
    );

    preparedSlots.push({
      ...slot,
      thumbnail_url: compressedThumbnail,
    });
  }

  return preparedSlots;
}

function cloneSlots(slots: SlotDefinition[]): SlotDefinition[] {
  return slots.map((slot, index) => ({
    ...slot,
    position: index + 1,
  }));
}

function buildDraftTemplate(name: string, slots: SlotDefinition[]): Template {
  return {
    id: `draft-${v4()}`,
    garage_id: '',
    name,
    slots: cloneSlots(slots),
    is_active: true,
    created_at: new Date().toISOString(),
  };
}

interface SlotRowProps {
  slot: SlotDefinition;
  onUpdate: (updated: SlotDefinition) => void;
  onDelete: () => void;
}

const SlotRow: React.FC<SlotRowProps> = ({ slot, onUpdate, onDelete }) => {
  const [expanded, setExpanded] = useState(false);
  const [thumbnailError, setThumbnailError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slot.slot_id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const handleField = <K extends keyof SlotDefinition>(key: K, value: SlotDefinition[K]) => {
    onUpdate({ ...slot, [key]: value });
  };

  const handleThumbnailFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    event.target.value = '';

    try {
      setThumbnailError('');
      const compressedThumbnail = await fileToCompressedThumbnail(file);
      handleField('thumbnail_url', compressedThumbnail);
    } catch (error) {
      setThumbnailError(error instanceof Error ? error.message : 'Thumbnail kon niet worden verwerkt.');
    }
  };

  return (
    <div ref={setNodeRef} style={style} className={clsx(
      'bg-carbon-800 border rounded-xl overflow-hidden transition-colors',
      isDragging ? 'border-accent' : 'border-carbon-700'
    )}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleThumbnailFile}
        className="hidden"
      />

      {/* Main row */}
      <div className="flex items-center gap-3 px-4 py-3">
        <button
          {...attributes}
          {...listeners}
          className="text-carbon-600 hover:text-carbon-400 cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical size={16} />
        </button>

        <span className="text-xs font-mono text-carbon-500 w-6 shrink-0">{slot.position}</span>

        <div className="w-14 h-10 shrink-0 rounded-lg border border-carbon-700 bg-carbon-900 overflow-hidden flex items-center justify-center">
          {slot.thumbnail_url ? (
            <img
              src={slot.thumbnail_url}
              alt={`Thumbnail voor ${slot.label}`}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-[10px] text-carbon-600 text-center px-1">Geen thumb</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-carbon-600 hover:border-carbon-500 bg-carbon-800 hover:bg-carbon-700 transition-all"
            title="Voeg een thumbnail toe voor de gebruiker"
          >
            <ImagePlus size={12} />
            {slot.thumbnail_url ? 'Wijzig' : 'Thumb'}
          </button>

          {slot.thumbnail_url && (
            <button
              type="button"
              onClick={() => handleField('thumbnail_url', undefined)}
              className="inline-flex items-center justify-center w-7 h-7 text-carbon-400 hover:text-danger rounded-lg border border-carbon-700 hover:border-danger/40 bg-carbon-800 transition-all"
              title="Verwijder thumbnail"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Label */}
        <input
          className="text-sm text-gray-200 bg-transparent border-b border-transparent hover:border-carbon-600 focus:border-accent focus:outline-none transition-colors flex-1 min-w-0 py-0.5"
          value={slot.label}
          onChange={(e) => handleField('label', e.target.value)}
          placeholder="Slot naam"
        />

        {/* Sub category */}
        <select
          value={slot.sub_category}
          onChange={(e) => handleField('sub_category', e.target.value as SubCategory)}
          className="text-xs bg-carbon-700 border border-carbon-600 rounded-lg px-2 py-1.5 text-gray-300 focus:outline-none focus:border-accent"
        >
          {SUB_CATEGORIES.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        {/* Threshold */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] text-carbon-500">T:</span>
          <input
            type="number"
            min={80} max={99}
            value={slot.threshold_pct}
            onChange={(e) => handleField('threshold_pct', Math.min(99, Math.max(80, parseInt(e.target.value) || 90)))}
            className="w-12 text-xs bg-carbon-700 border border-carbon-600 rounded-lg px-2 py-1 text-gray-300 font-mono focus:outline-none focus:border-accent text-center"
          />
          <span className="text-[10px] text-carbon-500">%</span>
        </div>

        {/* Max images */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] text-carbon-500">Max:</span>
          <input
            type="number"
            min={1} max={10}
            value={slot.max_images}
            onChange={(e) => handleField('max_images', Math.min(10, Math.max(1, parseInt(e.target.value) || 1)))}
            className="w-10 text-xs bg-carbon-700 border border-carbon-600 rounded-lg px-2 py-1 text-gray-300 font-mono focus:outline-none focus:border-accent text-center"
          />
        </div>

        {/* Actions */}
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-carbon-500 hover:text-gray-300 transition-colors"
          title="Meer opties"
        >
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        <button
          onClick={onDelete}
          className="text-carbon-600 hover:text-danger transition-colors"
          title="Verwijder slot"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Expanded section */}
      {expanded && (
        <div className="border-t border-carbon-700 px-4 py-3 grid grid-cols-2 gap-4 bg-carbon-900/50 animate-fade-in">
          {/* AI Prompt */}
          <div className="col-span-2">
            <label className="text-[11px] text-carbon-500 mb-1.5 block font-medium">AI Prompt</label>
            <textarea
              value={slot.ai_prompt}
              onChange={(e) => handleField('ai_prompt', e.target.value)}
              className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-xs text-gray-200 placeholder-carbon-500 px-3 py-2 resize-none focus:outline-none focus:border-accent transition-colors"
              rows={2}
              placeholder="Beschrijf wat de AI moet herkennen voor dit slot…"
            />
          </div>

          {/* Weights */}
          <div>
            <label className="text-[11px] text-carbon-500 mb-1.5 block font-medium flex items-center gap-1">
              Gewichten
              <Info size={10} className="text-carbon-600" />
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className="flex justify-between text-[10px] text-carbon-500 mb-1">
                  <span>Afbeelding</span>
                  <span className="font-mono">{slot.image_weight}%</span>
                </div>
                <input
                  type="range" min={0} max={100}
                  value={slot.image_weight}
                  onChange={(e) => {
                    const v = parseInt(e.target.value);
                    handleField('image_weight', v);
                    handleField('text_weight', 100 - v);
                  }}
                  className="w-full accent-accent"
                />
                <div className="flex justify-between text-[10px] text-carbon-500 mt-1">
                  <span>Tekst</span>
                  <span className="font-mono">{slot.text_weight}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Thumbnail URL */}
          <div>
            <label className="text-[11px] text-carbon-500 mb-1.5 block font-medium">Gebruikersthumbnail</label>
            <div className="flex items-start gap-3">
              <div className="w-24 h-16 shrink-0 rounded-xl border border-carbon-600 bg-carbon-800 overflow-hidden flex items-center justify-center">
                {slot.thumbnail_url ? (
                  <img
                    src={slot.thumbnail_url}
                    alt={`Voorbeeld van ${slot.label}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] text-carbon-600 text-center px-2">Nog geen thumbnail</span>
                )}
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 text-xs text-gray-300 hover:text-white px-3 py-2 rounded-xl border border-carbon-600 hover:border-carbon-500 bg-carbon-800 hover:bg-carbon-700 transition-all"
                  >
                    <ImagePlus size={13} />
                    {slot.thumbnail_url ? 'Thumbnail wijzigen' : 'Thumbnail toevoegen'}
                  </button>

                  {slot.thumbnail_url && (
                    <button
                      type="button"
                      onClick={() => handleField('thumbnail_url', undefined)}
                      className="inline-flex items-center gap-2 text-xs text-carbon-400 hover:text-danger px-3 py-2 rounded-xl border border-carbon-700 hover:border-danger/40 bg-carbon-800 transition-all"
                    >
                      <X size={13} />
                      Verwijderen
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-carbon-500 leading-relaxed">
                  Alleen als visuele referentie voor de gebruiker. Deze thumbnail wordt niet gebruikt voor classificatie of matching.
                </p>
                {thumbnailError && (
                  <p className="text-[11px] text-danger leading-relaxed">
                    {thumbnailError}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const TemplateEditor: React.FC = () => {
  const { saveTemplate, deleteTemplate, activeTemplate, templates, setActiveTemplate } = useAppStore();
  const [slots, setSlots] = useState<SlotDefinition[]>(
    activeTemplate?.slots ?? MOCK_TEMPLATE.slots
  );
  const [templateName, setTemplateName] = useState(activeTemplate?.name ?? MOCK_TEMPLATE.name);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const visibleTemplates = activeTemplate?.id.startsWith('draft-')
    ? [...templates, activeTemplate]
    : templates;

  useEffect(() => {
    const sourceTemplate = activeTemplate ?? MOCK_TEMPLATE;
    setSlots(sourceTemplate.slots);
    setTemplateName(sourceTemplate.name);
  }, [activeTemplate]);

  const handleTemplateSelect = (templateId: string) => {
    const nextTemplate = templates.find((template) => template.id === templateId);
    if (!nextTemplate) return;

    setActiveTemplate(nextTemplate);
    setSavedMsg('');
  };

  const handleCreateTemplate = () => {
    const templateNames = new Set(templates.map((template) => template.name));
    let nextName = 'Nieuwe gouden set';
    let suffix = 2;

    while (templateNames.has(nextName)) {
      nextName = `Nieuwe gouden set ${suffix}`;
      suffix += 1;
    }

    const baseSlots = activeTemplate?.slots ?? MOCK_TEMPLATE.slots;
    setActiveTemplate(buildDraftTemplate(nextName, baseSlots));
    setSavedMsg('');
  };

  const handleDeleteTemplate = async (templateToDelete = activeTemplate) => {
    if (!templateToDelete || templateToDelete.id.startsWith('draft-')) {
      setActiveTemplate(null);
      setSavedMsg('');
      return;
    }

    const confirmed = window.confirm(
      `Weet je zeker dat je "${templateToDelete.name}" wilt verwijderen?`
    );
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      await deleteTemplate(templateToDelete.id);
      setSavedMsg('Map verwijderd');
      setTimeout(() => setSavedMsg(''), 3000);
    } catch (error) {
      setSavedMsg(error instanceof Error ? error.message : 'Fout bij verwijderen');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIdx = slots.findIndex(s => s.slot_id === active.id);
      const newIdx = slots.findIndex(s => s.slot_id === over.id);
      const reordered = arrayMove(slots, oldIdx, newIdx).map((s, i) => ({ ...s, position: i + 1 }));
      setSlots(reordered);
    }
  };

  const addSlot = () => {
    const newSlot: SlotDefinition = {
      slot_id: v4(),
      position: slots.length + 1,
      label: `Positie ${slots.length + 1}`,
      sub_category: 'Exterior',
      ai_prompt: '',
      threshold_pct: 90,
      max_images: 1,
      image_weight: 70,
      text_weight: 30,
    };
    setSlots([...slots, newSlot]);
  };

  const updateSlot = (index: number, updated: SlotDefinition) => {
    setSlots(slots.map((s, i) => i === index ? updated : s));
  };

  const deleteSlot = (index: number) => {
    setSlots(slots.filter((_, i) => i !== index).map((s, i) => ({ ...s, position: i + 1 })));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const preparedSlots = await prepareSlotsForSave(slots);
      setSlots(preparedSlots);

      await saveTemplate({
        garage_id: '',
        name: templateName,
        slots: preparedSlots,
        is_active: true,
      });
      setSavedMsg('Opgeslagen ✓');
      setTimeout(() => setSavedMsg(''), 3000);
    } catch (error) {
      setSavedMsg(error instanceof Error ? error.message : 'Fout bij opslaan');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportJSON = () => {
    const json = JSON.stringify({ name: templateName, slots }, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateName.replace(/\s+/g, '_')}_template.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-6 py-4 border-b border-carbon-700 bg-carbon-900/80 backdrop-blur-sm">
        <div className="rounded-2xl border border-carbon-700 bg-carbon-950/70 px-4 py-4 mb-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[18rem] flex-1">
              <label className="text-[11px] uppercase tracking-[0.18em] text-carbon-500 mb-1.5 block">
                Kies Gouden Set / Map
              </label>
              <div className="relative">
                <select
                  value={activeTemplate?.id ?? ''}
                  onChange={(event) => handleTemplateSelect(event.target.value)}
                  className="w-full appearance-none bg-carbon-800 border border-carbon-600 rounded-xl text-sm text-gray-200 px-3 py-2.5 pr-10 focus:outline-none focus:border-accent"
                >
                  {visibleTemplates.length === 0 && (
                    <option value="">
                      Nog geen opgeslagen gouden sets
                    </option>
                  )}
                  {visibleTemplates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </select>
                <FolderOpen size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-carbon-500 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={handleCreateTemplate}
                className="inline-flex items-center gap-2 text-sm text-gray-300 hover:text-white px-5 py-2.5 rounded-xl border border-carbon-600 hover:border-carbon-500 bg-carbon-800 hover:bg-carbon-700 transition-all whitespace-nowrap"
              >
                <Plus size={15} />
                Nieuwe map
              </button>

              <button
                type="button"
                onClick={() => void handleDeleteTemplate()}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 text-sm px-5 py-2.5 rounded-xl border border-red-500/60 text-red-300 bg-red-500/12 hover:bg-red-500/18 transition-all whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Trash2 size={15} />
                {isDeleting ? 'Verwijderen…' : 'Verwijder map'}
              </button>
            </div>
          </div>

          {activeTemplate && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-carbon-700 bg-carbon-900/70 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.16em] text-carbon-500">Geselecteerde map</p>
                <p className="text-sm text-gray-200 truncate">{activeTemplate.name}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteTemplate()}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 text-xs text-danger hover:text-white px-3 py-2 rounded-lg border border-danger/40 bg-danger/10 hover:bg-danger/15 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 size={13} />
                {isDeleting ? 'Verwijderen…' : 'Verwijder'}
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mt-3">
            {visibleTemplates.length === 0 && (
              <div className="text-xs text-carbon-500">
                Er is nog geen gouden set voor dit account. Maak hierboven een nieuwe map aan.
              </div>
            )}

            {visibleTemplates.map((template) => (
              <div
                key={template.id}
                className={clsx(
                  'inline-flex items-center rounded-xl text-xs border transition-all overflow-hidden',
                  activeTemplate?.id === template.id
                    ? 'bg-accent text-white border-accent'
                    : 'bg-carbon-800 text-carbon-400 border-carbon-700 hover:border-carbon-500'
                )}
              >
                <button
                  type="button"
                  onClick={() => handleTemplateSelect(template.id)}
                  className={clsx(
                    'px-3 py-2 transition-colors',
                    activeTemplate?.id === template.id
                      ? 'text-white'
                      : 'hover:text-gray-200'
                  )}
                >
                  {template.name}
                  <span className="ml-2 text-[10px] opacity-75">
                    {template.slots.length} slots
                  </span>
                </button>
                {!template.id.startsWith('draft-') && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteTemplate(template)}
                    className={clsx(
                      'px-2.5 py-2 border-l transition-colors',
                      activeTemplate?.id === template.id
                        ? 'border-white/20 hover:bg-white/10'
                        : 'border-carbon-700 hover:bg-danger/10 hover:text-danger'
                    )}
                    title={`Verwijder ${template.name}`}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
        <div className="flex-1">
          <input
            type="text"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            className="text-lg font-semibold bg-transparent border-b border-transparent hover:border-carbon-600 focus:border-accent focus:outline-none text-gray-100 transition-colors py-0.5"
            placeholder="Template naam"
          />
          <p className="text-xs text-carbon-500 mt-0.5">{slots.length} slots geconfigureerd</p>
        </div>

        <button
          onClick={addSlot}
          className="flex items-center gap-2 text-sm text-gray-300 hover:text-white px-4 py-2 rounded-xl border border-carbon-600 hover:border-carbon-500 bg-carbon-800 hover:bg-carbon-700 transition-all"
        >
          <Plus size={15} />
          Voeg slot toe
        </button>

        <button
          onClick={handleExportJSON}
          className="flex items-center gap-2 text-sm text-gray-300 hover:text-white px-4 py-2 rounded-xl border border-carbon-600 hover:border-carbon-500 bg-carbon-800 hover:bg-carbon-700 transition-all"
        >
          <Download size={15} />
          Export JSON
        </button>

        <button
          type="button"
          onClick={() => void handleDeleteTemplate()}
          disabled={!activeTemplate || isDeleting}
          className="flex items-center gap-2 text-sm text-danger hover:text-white px-4 py-2 rounded-xl border border-danger/40 bg-danger/10 hover:bg-danger/15 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Trash2 size={15} />
          {isDeleting ? 'Verwijderen…' : 'Verwijder map'}
        </button>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 text-sm bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-xl font-medium disabled:opacity-60 transition-all"
        >
          <Save size={15} />
          {isSaving ? 'Opslaan…' : 'Opslaan'}
        </button>

        {savedMsg && (
          <span className={clsx(
            'text-sm font-medium',
            savedMsg.includes('✓') ? 'text-success' : 'text-danger'
          )}>
            {savedMsg}
          </span>
        )}
        </div>
      </div>

      {/* Column headers */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-carbon-800 bg-carbon-950">
        <div className="w-4" />
        <span className="text-[10px] text-carbon-600 w-6">#</span>
        <span className="text-[10px] text-carbon-600 w-14">Thumb</span>
        <span className="text-[10px] text-carbon-600 flex-1">Label</span>
        <span className="text-[10px] text-carbon-600 w-28">Subcategorie</span>
        <span className="text-[10px] text-carbon-600 w-20">Threshold</span>
        <span className="text-[10px] text-carbon-600 w-16">Max foto's</span>
        <div className="w-16" />
      </div>

      {/* Slots list */}
      <div className="flex-1 overflow-y-auto p-4">
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <SortableContext items={slots.map(s => s.slot_id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {slots.map((slot, i) => (
                <SlotRow
                  key={slot.slot_id}
                  slot={slot}
                  onUpdate={(updated) => updateSlot(i, updated)}
                  onDelete={() => deleteSlot(i)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        {slots.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-14 h-14 rounded-2xl bg-carbon-800 flex items-center justify-center">
              <Plus size={24} className="text-carbon-500" />
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-400 font-medium">Geen slots geconfigureerd</p>
              <p className="text-xs text-carbon-500 mt-1">Voeg een slot toe om te beginnen</p>
            </div>
            <button
              onClick={addSlot}
              className="text-sm text-accent hover:underline"
            >
              Voeg slot toe
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
