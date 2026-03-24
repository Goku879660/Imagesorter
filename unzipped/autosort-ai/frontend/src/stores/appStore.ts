import { create } from 'zustand';
import { Template, JobResult, JobStatus, SidebarPhoto, AssignedSlot, UndoAction, EnhancementMode } from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';
const ACTIVE_GARAGE_KEY = 'autosort_active_garage_id';

interface DemoSettings {
  autoAcceptThreshold: number;
  apiKeys: {
    openai: string;
    gemini: string;
    anthropic: string;
  };
}

interface StoredGarageData {
  token: string;
  garageId: string;
  garageName: string;
  demoSettings?: DemoSettings;
  activeTemplateId?: string;
}

const defaultDemoSettings: DemoSettings = {
  autoAcceptThreshold: 90,
  apiKeys: {
    openai: '',
    gemini: '',
    anthropic: '',
  },
};

function garageStorageKey(garageId: string) {
  return `autosort_${garageId}_data`;
}

function loadStoredGarageDataForGarage(garageId: string): StoredGarageData | null {
  const raw = localStorage.getItem(garageStorageKey(garageId));
  if (!raw) return null;

  try {
    return JSON.parse(raw) as StoredGarageData;
  } catch {
    return null;
  }
}

function loadStoredGarageData(): StoredGarageData | null {
  const garageId = localStorage.getItem(ACTIVE_GARAGE_KEY);
  if (!garageId) return null;

  return loadStoredGarageDataForGarage(garageId);
}

function mergeDemoSettings(settings: DemoSettings | undefined): DemoSettings {
  return {
    ...defaultDemoSettings,
    ...(settings ?? {}),
    apiKeys: {
      ...defaultDemoSettings.apiKeys,
      ...(settings?.apiKeys ?? {}),
    },
  };
}

function persistGarageData(data: StoredGarageData) {
  localStorage.setItem(ACTIVE_GARAGE_KEY, data.garageId);
  localStorage.setItem(garageStorageKey(data.garageId), JSON.stringify(data));
}

const storedGarageData = loadStoredGarageData();

function loadDemoSettings(): DemoSettings {
  return mergeDemoSettings(storedGarageData?.demoSettings);
}

interface AppState {
  // Auth
  token: string | null;
  garageId: string | null;
  garageName: string | null;

  // Templates
  templates: Template[];
  activeTemplate: Template | null;

  // Current Job
  currentJobId: string | null;
  jobStatus: JobStatus | null;
  jobResult: JobResult | null;
  isProcessing: boolean;

  // UI
  prefixName: string;
  enhancementMode: EnhancementMode;
  demoSettings: DemoSettings;
  undoStack: UndoAction[];
  redoStack: UndoAction[];

  // Actions
  setAuth: (token: string, garageId: string, garageName: string) => void;
  logout: () => void;
  setTemplates: (templates: Template[]) => void;
  setActiveTemplate: (template: Template | null) => void;
  setJobResult: (result: JobResult) => void;
  setPrefixName: (name: string) => void;
  setEnhancementMode: (mode: EnhancementMode) => void;
  setAutoAcceptThreshold: (threshold: number) => void;
  setDemoApiKey: (provider: keyof DemoSettings['apiKeys'], value: string) => void;

  // Undo/Redo
  pushUndo: (action: UndoAction) => void;
  undo: () => void;
  redo: () => void;

  // Slot manipulation
  assignPhotoToSlot: (
    slotId: string,
    photo: SidebarPhoto | AssignedSlot['images'][0],
    fromSlotId?: string,
    replacePhotoId?: string
  ) => void;
  acceptAllAboveThreshold: () => void;

  // API
  uploadBatch: (files: File[], templateId: string) => Promise<void>;
  pollJobStatus: (jobId: string) => void;
  exportBatch: () => Promise<string | null>;
  fetchTemplates: (preferredTemplateId?: string) => Promise<void>;
  saveTemplate: (template: Omit<Template, 'id' | 'created_at'>) => Promise<string>;
  deleteTemplate: (templateId: string) => Promise<void>;
  importJsonClassification: (jobId: string, fotos: Array<{
    bestandsnaam: string;
    label: string;
    confidence: number;
    redenering?: string;
  }>) => Promise<string[]>;
}

export const useAppStore = create<AppState>((set, get) => ({
  token: storedGarageData?.token ?? null,
  garageId: storedGarageData?.garageId ?? null,
  garageName: storedGarageData?.garageName ?? null,
  templates: [],
  activeTemplate: null,
  currentJobId: null,
  jobStatus: null,
  jobResult: null,
  isProcessing: false,
  prefixName: 'auto',
  enhancementMode: 'Selective',
  demoSettings: loadDemoSettings(),
  undoStack: [],
  redoStack: [],

  setAuth: (token, garageId, garageName) => {
    const existingGarageData = loadStoredGarageDataForGarage(garageId);
    set({
      templates: [],
      activeTemplate: null,
      jobStatus: null,
      jobResult: null,
      currentJobId: null,
      undoStack: [],
      redoStack: [],
    });
    persistGarageData({
      token,
      garageId,
      garageName,
      demoSettings: get().demoSettings,
      activeTemplateId: existingGarageData?.activeTemplateId,
    });
    set({ token, garageId, garageName });
  },

  logout: () => {
    const { garageId } = get();
    if (garageId) {
      localStorage.removeItem(garageStorageKey(garageId));
    }
    localStorage.removeItem(ACTIVE_GARAGE_KEY);
    set({
      token: null,
      garageId: null,
      garageName: null,
      templates: [],
      activeTemplate: null,
      jobStatus: null,
      jobResult: null,
      currentJobId: null,
      undoStack: [],
      redoStack: [],
    });
  },

  setTemplates: (templates) => set({ templates }),
  setActiveTemplate: (template) => {
    const state = get();
    if (state.garageId && state.token && state.garageName) {
      persistGarageData({
        token: state.token,
        garageId: state.garageId,
        garageName: state.garageName,
        demoSettings: state.demoSettings,
        activeTemplateId: template?.id,
      });
    }

    set({ activeTemplate: template });
  },
  setJobResult: (result) => set({ jobResult: result }),
  setPrefixName: (name) => set({ prefixName: name }),
  setEnhancementMode: (mode) => set({ enhancementMode: mode }),
  setAutoAcceptThreshold: (threshold) => set((state) => {
    const next = {
      ...state.demoSettings,
      autoAcceptThreshold: Math.min(99, Math.max(0, threshold)),
    };
    if (state.garageId && state.token && state.garageName) {
      persistGarageData({
        token: state.token,
        garageId: state.garageId,
        garageName: state.garageName,
        demoSettings: next,
      });
    }
    return { demoSettings: next };
  }),
  setDemoApiKey: (provider, value) => set((state) => {
    const next = {
      ...state.demoSettings,
      apiKeys: {
        ...state.demoSettings.apiKeys,
        [provider]: value,
      },
    };
    if (state.garageId && state.token && state.garageName) {
      persistGarageData({
        token: state.token,
        garageId: state.garageId,
        garageName: state.garageName,
        demoSettings: next,
      });
    }
    return { demoSettings: next };
  }),

  pushUndo: (action) => set((state) => ({
    undoStack: [...state.undoStack.slice(-19), action],
    redoStack: [],
  })),

  undo: () => {
    const { undoStack, jobResult } = get();
    if (!undoStack.length || !jobResult) return;
    const action = undoStack[undoStack.length - 1];

    // Revert: move photo back
    const newSlots = jobResult.assigned_slots.map(slot => {
      if (slot.slot_id === action.to_slot_id) {
        return { ...slot, images: slot.images.filter(img => img.photo_id !== action.photo_id) };
      }
      return slot;
    });

    set((state) => ({
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, action],
      jobResult: { ...jobResult, assigned_slots: newSlots },
    }));
  },

  redo: () => {
    const { redoStack, jobResult } = get();
    if (!redoStack.length || !jobResult) return;
    const action = redoStack[redoStack.length - 1];

    set((state) => ({
      redoStack: state.redoStack.slice(0, -1),
      undoStack: [...state.undoStack, action],
    }));
  },

  assignPhotoToSlot: (slotId, photo, fromSlotId, replacePhotoId) => {
    const { jobResult } = get();
    if (!jobResult) return;

    const assignedImage = {
      photo_id: photo.photo_id,
      filename: photo.filename,
      thumb_url: photo.thumb_url,
      confidence_pct: 'confidence_pct' in photo ? photo.confidence_pct : 100,
      is_enhanced: 'is_enhanced' in photo ? photo.is_enhanced : false,
    };

    const targetSlot = jobResult.assigned_slots.find(slot => slot.slot_id === slotId);
    const replacedImage = replacePhotoId && targetSlot
      ? targetSlot.images.find(img => img.photo_id === replacePhotoId)
      : undefined;

    const newSlots = jobResult.assigned_slots.map(slot => {
      if (slot.slot_id === slotId) {
        const nextImages = replacePhotoId
          ? slot.images.map(img => img.photo_id === replacePhotoId ? assignedImage : img)
          : [...slot.images, assignedImage];
        return { ...slot, images: nextImages };
      }
      if (fromSlotId && slot.slot_id === fromSlotId) {
        return { ...slot, images: slot.images.filter(img => img.photo_id !== photo.photo_id) };
      }
      return slot;
    });

    let newSidebar = fromSlotId
      ? jobResult.sidebar
      : jobResult.sidebar.filter(p => p.photo_id !== photo.photo_id);

    if (replacedImage) {
      const displacedSidebarPhoto: SidebarPhoto = {
        photo_id: replacedImage.photo_id,
        filename: replacedImage.filename,
        thumb_url: replacedImage.thumb_url,
        top_predictions: [{
          slot_id: slotId,
          confidence_pct: replacedImage.confidence_pct,
        }],
      };

      if (fromSlotId) {
        const sourceSlot = jobResult.assigned_slots.find(slot => slot.slot_id === fromSlotId);
        if (sourceSlot) {
          newSidebar = newSidebar.filter(p => p.photo_id !== displacedSidebarPhoto.photo_id);
          const swappedIntoSource = {
            ...sourceSlot,
            images: [...sourceSlot.images, displacedSidebarPhoto].map(img => ({
              photo_id: img.photo_id,
              filename: img.filename,
              thumb_url: img.thumb_url,
              confidence_pct: 'confidence_pct' in img ? img.confidence_pct : 100,
              is_enhanced: 'is_enhanced' in img ? img.is_enhanced : false,
            })),
          };

          const swappedSlots = newSlots.map(slot =>
            slot.slot_id === fromSlotId ? swappedIntoSource : slot
          );

          get().pushUndo({
            type: 'move',
            to_slot_id: slotId,
            from_slot_id: fromSlotId,
            photo_id: photo.photo_id,
            previous_photo_id: replacePhotoId,
          });

          set({ jobResult: { ...jobResult, assigned_slots: swappedSlots, sidebar: newSidebar } });
          return;
        }
      } else {
        newSidebar = [displacedSidebarPhoto, ...newSidebar];
      }
    }

    get().pushUndo({
      type: replacePhotoId ? 'move' : 'assign',
      to_slot_id: slotId,
      photo_id: photo.photo_id,
      from_slot_id: fromSlotId,
      previous_photo_id: replacePhotoId,
    });

    set({ jobResult: { ...jobResult, assigned_slots: newSlots, sidebar: newSidebar } });
  },

  acceptAllAboveThreshold: () => {
    const { jobResult, activeTemplate, demoSettings } = get();
    if (!jobResult || !activeTemplate) return;

    const threshold = demoSettings.autoAcceptThreshold;
    jobResult.sidebar.forEach(photo => {
      const bestPrediction = photo.top_predictions[0];
      if (bestPrediction && bestPrediction.confidence_pct >= threshold) {
        get().assignPhotoToSlot(bestPrediction.slot_id, photo);
      }
    });
  },

  uploadBatch: async (files, templateId) => {
    const { token, prefixName, enhancementMode } = get();
    set({ isProcessing: true });

    const formData = new FormData();
    files.forEach(f => formData.append('files', f));
    formData.append('template_id', templateId);
    formData.append('prefix', prefixName);
    formData.append('enhancement_mode', enhancementMode);

    try {
      const res = await fetch(`${API_BASE}/jobs/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      set({ currentJobId: data.job_id });
      get().pollJobStatus(data.job_id);
    } catch (err) {
      console.error('Upload failed:', err);
      set({ isProcessing: false });
    }
  },

  pollJobStatus: (jobId) => {
    const { token } = get();
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/jobs/${jobId}/status`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const status: JobStatus = await res.json();
        set({ jobStatus: status });

        if (status.status === 'done') {
          clearInterval(interval);
          const resultRes = await fetch(`${API_BASE}/jobs/${jobId}/result`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const result: JobResult = await resultRes.json();
          set({ jobResult: result, isProcessing: false });
        } else if (status.status === 'failed') {
          clearInterval(interval);
          set({ isProcessing: false });
        }
      } catch (err) {
        console.error('Poll error:', err);
        clearInterval(interval);
        set({ isProcessing: false });
      }
    }, 2000);
  },

  exportBatch: async () => {
    const { token, currentJobId, prefixName } = get();
    if (!currentJobId) return null;

    try {
      const res = await fetch(`${API_BASE}/jobs/${currentJobId}/export`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: prefixName, include_enhanced: true }),
      });
      const data = await res.json();
      return data.zip_url;
    } catch (err) {
      console.error('Export failed:', err);
      return null;
    }
  },

  fetchTemplates: async (preferredTemplateId) => {
    const { token, garageId, garageName, demoSettings } = get();
    if (!token) return;

    try {
      const res = await fetch(`${API_BASE}/templates`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error ?? 'Templates ophalen is mislukt.');
      }

      const storedGarageData = garageId ? loadStoredGarageDataForGarage(garageId) : null;
      const nextActiveTemplateId = preferredTemplateId
        ?? storedGarageData?.activeTemplateId
        ?? get().activeTemplate?.id;
      const nextActiveTemplate = Array.isArray(data)
        ? data.find((template: Template) => template.id === nextActiveTemplateId) ?? data[0] ?? null
        : null;

      if (garageId && garageName) {
        persistGarageData({
          token,
          garageId,
          garageName,
          demoSettings,
          activeTemplateId: nextActiveTemplate?.id,
        });
      }

      set({
        templates: Array.isArray(data) ? data : [],
        activeTemplate: nextActiveTemplate,
      });
    } catch (err) {
      console.error('Fetch templates failed:', err);
    }
  },

  saveTemplate: async (template) => {
    const { token, activeTemplate } = get();
    const shouldUpdate = Boolean(activeTemplate?.id && !activeTemplate.id.startsWith('tpl-demo-'));
    const endpoint = shouldUpdate ? `${API_BASE}/templates/${activeTemplate!.id}` : `${API_BASE}/templates`;
    const method = shouldUpdate ? 'PUT' : 'POST';

    const res = await fetch(endpoint, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(template),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data?.error ?? 'Opslaan van de gouden set is mislukt.');
    }

    const savedTemplateId = shouldUpdate
      ? activeTemplate!.id
      : data.template_id;

    await get().fetchTemplates(savedTemplateId);
    return savedTemplateId;
  },

  deleteTemplate: async (templateId) => {
    const { token, garageId, garageName, demoSettings, activeTemplate } = get();

    if (!token) {
      throw new Error('Je bent niet ingelogd.');
    }

    const res = await fetch(`${API_BASE}/templates/${templateId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });

    let data: { error?: string } | null = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      throw new Error(data?.error ?? 'Verwijderen van de gouden set is mislukt.');
    }

    const remainingTemplates = get().templates.filter((template) => template.id !== templateId);
    const nextActiveTemplate = activeTemplate?.id === templateId
      ? remainingTemplates[0] ?? null
      : get().activeTemplate;

    if (garageId && garageName) {
      persistGarageData({
        token,
        garageId,
        garageName,
        demoSettings,
        activeTemplateId: nextActiveTemplate?.id,
      });
    }

    set({
      templates: remainingTemplates,
      activeTemplate: nextActiveTemplate,
    });
  },

  importJsonClassification: async (jobId, fotos) => {
    const token = get().token;
    const response = await fetch(`${API_BASE}/jobs/${jobId}/import-json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ fotos }),
    });
    if (!response.ok) throw new Error('Import mislukt');
    const { result, warnings } = await response.json();
    set({ jobResult: result });
    return warnings;
  },
}));
