import React, { useState, useCallback, useRef } from 'react';
import {
  DndContext, DragEndEvent, DragOverlay, DragStartEvent,
  PointerSensor, useSensor, useSensors
} from '@dnd-kit/core';
import {
  Download, RotateCcw, RotateCw, CheckCheck, Zap, ChevronDown, FolderOpen
} from 'lucide-react';
import clsx from 'clsx';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../stores/appStore';
import { MOCK_TEMPLATE, generateMockJobResult } from '../../utils/mockData';
import { Grid } from './Grid';
import { Sidebar } from './Sidebar';
import { UploadZone } from './UploadZone';
import { ProgressIndicator } from './ProgressIndicator';
import { FeedbackModal } from './FeedbackModal';
import { SidebarPhoto, EnhancementMode, AssignedSlot } from '../../types';

const ENHANCEMENT_OPTIONS: EnhancementMode[] = ['Off', 'ExportOnly', 'Selective', 'All'];

export const Dashboard: React.FC = () => {
  const {
    jobResult, jobStatus, isProcessing,
    prefixName, setPrefixName,
    enhancementMode, setEnhancementMode,
    demoSettings,
    activeTemplate, setActiveTemplate, templates,
    setJobResult,
    assignPhotoToSlot,
    acceptAllAboveThreshold,
    undo, redo, undoStack, redoStack,
    exportBatch, uploadBatch, importJsonClassification,
    currentJobId,
  } = useAppStore();
  const navigate = useNavigate();

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [activeDragData, setActiveDragData] = useState<any>(null);
  const [feedbackModal, setFeedbackModal] = useState<{
    open: boolean;
    slotId: string;
    slotLabel: string;
    photo: SidebarPhoto | AssignedSlot['images'][0] | null;
    fromSlotId?: string;
    replacePhotoId?: string;
  }>({ open: false, slotId: '', slotLabel: '', photo: null });
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const [importError, setImportError] = useState('');
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const template = activeTemplate ?? null;
  const slotDefinitions = template?.slots ?? [];

  // Demo mode: generate mock result
  const startDemo = useCallback(() => {
    setActiveTemplate(MOCK_TEMPLATE);
    const mockResult = generateMockJobResult(MOCK_TEMPLATE);
    setJobResult(mockResult);
  }, [setActiveTemplate, setJobResult]);

  const handleFiles = useCallback((files: File[]) => {
    if (!template?.id || template.id.startsWith('draft-')) return;
    setPrefixName(files[0]?.name?.split('/')[0]?.replace(/\.\w+$/, '') ?? 'auto');
    uploadBatch(files, template.id);
  }, [template, uploadBatch, setPrefixName]);

  const handleTemplateSelect = (templateId: string) => {
    const nextTemplate = templates.find((item) => item.id === templateId);
    if (!nextTemplate) return;
    setActiveTemplate(nextTemplate);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
    setActiveDragData(event.active.data.current);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    setActiveDragData(null);
    const { over, active } = event;
    if (!over || !template) return;

    const targetSlotId = String(over.id);
    const data = active.data.current as any;
    const targetSlot = jobResult?.assigned_slots.find(s => s.slot_id === targetSlotId);
    const slotDef = slotDefinitions.find(s => s.slot_id === targetSlotId);

    if (!targetSlot || !slotDef) return;
    const replacePhotoId =
      targetSlot.images.length >= slotDef.max_images
        ? targetSlot.images[0]?.photo_id
        : undefined;

    if (data?.source === 'sidebar') {
      const photo = data.photo as SidebarPhoto;
      setFeedbackModal({
        open: true,
        slotId: targetSlotId,
        slotLabel: targetSlot.slot_name,
        photo,
        fromSlotId: undefined,
        replacePhotoId,
      });
    } else if (data?.source === 'slot') {
      const photo = data.photo;
      if (data.fromSlotId === targetSlotId) return;
      setFeedbackModal({
        open: true,
        slotId: targetSlotId,
        slotLabel: targetSlot.slot_name,
        photo,
        fromSlotId: data.fromSlotId,
        replacePhotoId,
      });
    }
  };

  const handleFeedbackConfirm = (feedbackText: string) => {
    const { photo, slotId, fromSlotId, replacePhotoId } = feedbackModal;
    if (!photo) return;
    assignPhotoToSlot(slotId, photo as any, fromSlotId, replacePhotoId);
    setFeedbackModal({ open: false, slotId: '', slotLabel: '', photo: null });
    // TODO: POST feedback to server if feedbackText provided
  };

  const handleExport = async () => {
    setIsExporting(true);
    const url = await exportBatch();
    setIsExporting(false);
    if (url) {
      // In demo mode, just show a toast
      alert(`ZIP gereed: ${url}`);
    }
  };

  const handleImportClick = () => {
    if (isImporting || !currentJobId) return;
    jsonInputRef.current?.click();
  };

  const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file || !currentJobId) return;

    setImportMessage('');
    setImportError('');
    setImportWarnings([]);
    setIsImporting(true);

    try {
      const raw = await file.text();
      let parsed: any;

      try {
        parsed = JSON.parse(raw);
      } catch {
        setImportError('Ongeldig JSON bestand. Controleer het formaat.');
        return;
      }

      if (!Array.isArray(parsed?.fotos)) {
        setImportError("Het bestand heeft geen 'fotos' lijst.");
        return;
      }

      const warnings = await importJsonClassification(currentJobId, parsed.fotos);
      const importedCount = Math.max(0, parsed.fotos.length - warnings.length);

      setImportMessage(`${importedCount} foto's ingeladen via JSON import`);
      setImportWarnings(warnings);
      setImportError('');
    } catch {
      setImportError('Import mislukt. Probeer opnieuw.');
      setImportMessage('');
      setImportWarnings([]);
    } finally {
      setIsImporting(false);
    }
  };

  const assigned = jobResult?.assigned_slots.filter(s => s.images.length > 0).length ?? 0;
  const total = jobResult?.assigned_slots.length ?? 0;

  return (
    <div className="flex flex-col h-full">
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImportFileChange}
      />

      {/* Toolbar */}
      {jobResult && (
        <div className="flex items-center gap-3 px-6 py-3 border-b border-carbon-700 bg-carbon-900/80 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <button
              onClick={undo}
              disabled={!undoStack.length}
              className="p-1.5 rounded-lg text-carbon-500 hover:text-gray-300 hover:bg-carbon-700 disabled:opacity-30 transition-all"
              title="Ongedaan maken"
            >
              <RotateCcw size={15} />
            </button>
            <button
              onClick={redo}
              disabled={!redoStack.length}
              className="p-1.5 rounded-lg text-carbon-500 hover:text-gray-300 hover:bg-carbon-700 disabled:opacity-30 transition-all"
              title="Opnieuw uitvoeren"
            >
              <RotateCw size={15} />
            </button>
          </div>

          <div className="w-px h-5 bg-carbon-700" />

          <button
            onClick={acceptAllAboveThreshold}
            className="flex items-center gap-1.5 text-xs text-gray-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-carbon-700 transition-all"
          >
            <CheckCheck size={14} />
            Accepteer alle ≥ {demoSettings.autoAcceptThreshold}%
          </button>

          <div className="w-px h-5 bg-carbon-700" />

          {/* Stats */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-success font-mono font-medium">{assigned}</span>
            <span className="text-carbon-500">/</span>
            <span className="text-gray-400 font-mono">{total}</span>
            <span className="text-carbon-500 ml-0.5">slots gevuld</span>
          </div>

          <div className="flex-1" />

          {/* Enhancement mode */}
          <div className="relative group">
            <button className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-200 px-3 py-1.5 rounded-lg border border-carbon-600 hover:border-carbon-500 bg-carbon-800 transition-all">
              <Zap size={13} className="text-warning" />
              Gemini: {enhancementMode}
              <ChevronDown size={12} />
            </button>
            <div className="absolute right-0 top-full mt-1 bg-carbon-800 border border-carbon-600 rounded-xl overflow-hidden shadow-2xl hidden group-hover:block z-20 min-w-[120px]">
              {ENHANCEMENT_OPTIONS.map(opt => (
                <button
                  key={opt}
                  onClick={() => setEnhancementMode(opt)}
                  className={clsx(
                    'w-full text-left px-3 py-2 text-xs transition-colors',
                    enhancementMode === opt
                      ? 'text-accent bg-accent-dim'
                      : 'text-gray-400 hover:text-gray-200 hover:bg-carbon-700'
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {/* Prefix input */}
          <input
            type="text"
            value={prefixName}
            onChange={(e) => setPrefixName(e.target.value)}
            className="text-xs bg-carbon-800 border border-carbon-600 rounded-lg px-3 py-1.5 text-gray-300 focus:outline-none focus:border-accent w-36 font-mono"
            placeholder="Prefix naam"
          />

          {/* Export */}
          <button
            onClick={handleExport}
            disabled={isExporting || assigned === 0}
            className="flex items-center gap-2 text-xs bg-accent hover:bg-accent-hover text-white px-4 py-1.5 rounded-lg font-medium disabled:opacity-50 transition-all"
          >
            <Download size={14} />
            {isExporting ? 'Exporteren…' : 'Download als ZIP'}
          </button>

          {currentJobId && (
            <button
              onClick={handleImportClick}
              disabled={isImporting}
              className="flex items-center gap-2 text-xs text-gray-300 hover:text-white px-4 py-1.5 rounded-lg border border-carbon-600 hover:border-carbon-500 bg-carbon-800 transition-all disabled:opacity-50"
            >
              <FolderOpen size={14} />
              {isImporting ? 'Importeren…' : 'Importeer JSON'}
            </button>
          )}
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Grid area */}
        <div className="flex-1 overflow-y-auto p-6">
          {!jobResult && !isProcessing && (
            <div className="max-w-xl mx-auto mt-8">
              <div className="mb-6 text-center">
                <h2 className="text-xl font-semibold text-gray-100 mb-2">Nieuwe batch starten</h2>
                <p className="text-sm text-carbon-500">
                  Kies welke hoofdmap / gouden set het beste past bij deze fotoserie.
                </p>
              </div>

              <div className="mb-5 space-y-3">
                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-carbon-500 mb-1.5 block">
                    Hoofdmap / Gouden Set voor sorteren
                  </span>
                  <div className="relative">
                    <select
                      value={template?.id ?? ''}
                      onChange={(event) => handleTemplateSelect(event.target.value)}
                      className="w-full appearance-none bg-carbon-800 border border-carbon-600 rounded-xl text-sm text-gray-200 px-3 py-3 pr-10 focus:outline-none focus:border-accent"
                    >
                      {templates.length === 0 && (
                        <option value="">
                          Nog geen opgeslagen gouden sets
                        </option>
                      )}
                      {templates.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    <FolderOpen size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-carbon-500 pointer-events-none" />
                  </div>
                </label>

                <div className="flex items-center justify-between rounded-xl border border-carbon-700 bg-carbon-900/70 px-4 py-3">
                  <div>
                    <p className="text-sm text-gray-200">
                      {template ? template.name : 'Nog geen gouden set geselecteerd'}
                    </p>
                    <p className="text-xs text-carbon-500 mt-1">
                      {template
                        ? `${template.slots.length} slots actief voor deze sorteerrun`
                        : 'Maak eerst een gouden set aan of kies een bestaande set.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/template')}
                    className="text-xs text-accent hover:text-white px-3 py-2 rounded-lg border border-accent/30 hover:border-accent bg-accent/10 transition-all"
                  >
                    Beheer sets
                  </button>
                </div>
              </div>

              {!template && (
                <div className="mb-5 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
                  Je hebt nog geen gouden set geselecteerd. Maak eerst een set aan in Gouden Set.
                </div>
              )}

              <UploadZone onFiles={handleFiles} disabled={isProcessing || !template} />
              <div className="mt-4 text-center">
                <button
                  onClick={startDemo}
                  className="text-xs text-carbon-500 hover:text-gray-300 underline transition-colors"
                >
                  Demo modus starten (zonder upload)
                </button>
              </div>
            </div>
          )}

          {isProcessing && jobStatus && (
            <div className="max-w-xl mx-auto mt-8">
              {currentJobId && (
                <div className="mb-4 flex justify-center">
                  <button
                    onClick={handleImportClick}
                    disabled={isImporting}
                    className="flex items-center gap-2 text-xs text-gray-300 hover:text-white px-4 py-2 rounded-lg border border-carbon-600 hover:border-carbon-500 bg-carbon-800 transition-all disabled:opacity-50"
                  >
                    <FolderOpen size={14} />
                    {isImporting ? 'Importeren…' : 'Importeer JSON'}
                  </button>
                </div>
              )}
              <ProgressIndicator status={jobStatus.status} progress={jobStatus.progress} />
            </div>
          )}

          {isProcessing && !jobStatus && (
            <div className="max-w-xl mx-auto mt-8">
              {currentJobId && (
                <div className="mb-4 flex justify-center">
                  <button
                    onClick={handleImportClick}
                    disabled={isImporting}
                    className="flex items-center gap-2 text-xs text-gray-300 hover:text-white px-4 py-2 rounded-lg border border-carbon-600 hover:border-carbon-500 bg-carbon-800 transition-all disabled:opacity-50"
                  >
                    <FolderOpen size={14} />
                    {isImporting ? 'Importeren…' : 'Importeer JSON'}
                  </button>
                </div>
              )}
              <ProgressIndicator status="uploading" progress={10} />
            </div>
          )}

          {(importMessage || importError || importWarnings.length > 0) && (
            <div className="max-w-xl mx-auto mt-4 space-y-2">
              {importMessage && (
                <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
                  {importMessage}
                </div>
              )}
              {importError && (
                <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
                  {importError}
                </div>
              )}
              {importWarnings.length > 0 && (
                <div className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
                  Niet gevonden: {importWarnings.join(', ')}
                </div>
              )}
            </div>
          )}

          {jobResult && (
            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
              <div className="flex flex-1 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6">
              <Grid
                slots={jobResult.assigned_slots}
                slotDefs={slotDefinitions}
                onImageClick={(photoId, slotId) => {
                  // TODO: open image detail modal
                }}
              />

                </div>

                <div className="w-64 border-l border-carbon-700 bg-carbon-900 shrink-0 overflow-hidden flex flex-col">
                  <Sidebar
                    photos={jobResult.sidebar}
                    threshold={demoSettings.autoAcceptThreshold}
                  />
                </div>
              </div>

              <DragOverlay>
                {activeDragData && (
                  <div className="w-28 h-20 rounded-lg overflow-hidden border-2 border-accent shadow-2xl opacity-95 ring-2 ring-white/10 bg-carbon-900" style={{ zIndex: 9999 }}>
                    <img
                      src={activeDragData.photo?.thumb_url}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </DragOverlay>
            </DndContext>
          )}
        </div>
      </div>

      <FeedbackModal
        isOpen={feedbackModal.open}
        slotLabel={feedbackModal.slotLabel}
        onConfirm={handleFeedbackConfirm}
        onCancel={() => setFeedbackModal(prev => ({ ...prev, open: false }))}
      />
    </div>
  );
};
