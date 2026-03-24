import React, { useState, useCallback } from 'react';
import {
  DndContext, DragEndEvent, DragOverlay, DragStartEvent,
  PointerSensor, useSensor, useSensors
} from '@dnd-kit/core';
import {
  Download, RotateCcw, RotateCw, CheckCheck, Zap, ChevronDown
} from 'lucide-react';
import clsx from 'clsx';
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
    activeTemplate, setActiveTemplate,
    setJobResult,
    assignPhotoToSlot,
    acceptAllAboveThreshold,
    undo, redo, undoStack, redoStack,
    exportBatch, uploadBatch,
    currentJobId,
  } = useAppStore();

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [activeDragData, setActiveDragData] = useState<any>(null);
  const [feedbackModal, setFeedbackModal] = useState<{
    open: boolean;
    slotId: string;
    slotLabel: string;
    photo: SidebarPhoto | null;
    fromSlotId?: string;
  }>({ open: false, slotId: '', slotLabel: '', photo: null });
  const [isExporting, setIsExporting] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const template = activeTemplate ?? MOCK_TEMPLATE;

  // Demo mode: generate mock result
  const startDemo = useCallback(() => {
    setActiveTemplate(MOCK_TEMPLATE);
    const mockResult = generateMockJobResult(MOCK_TEMPLATE);
    setJobResult(mockResult);
  }, [setActiveTemplate, setJobResult]);

  const handleFiles = useCallback((files: File[]) => {
    if (!template.id) return;
    setPrefixName(files[0]?.name?.split('/')[0]?.replace(/\.\w+$/, '') ?? 'auto');
    uploadBatch(files, template.id);
  }, [template, uploadBatch, setPrefixName]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
    setActiveDragData(event.active.data.current);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    setActiveDragData(null);
    const { over, active } = event;
    if (!over) return;

    const targetSlotId = String(over.id);
    const data = active.data.current as any;
    const targetSlot = jobResult?.assigned_slots.find(s => s.slot_id === targetSlotId);
    const slotDef = template.slots.find(s => s.slot_id === targetSlotId);

    if (!targetSlot || !slotDef) return;
    if (targetSlot.images.length >= slotDef.max_images) return;

    if (data?.source === 'sidebar') {
      const photo = data.photo as SidebarPhoto;
      setFeedbackModal({
        open: true,
        slotId: targetSlotId,
        slotLabel: targetSlot.slot_name,
        photo,
        fromSlotId: undefined,
      });
    } else if (data?.source === 'slot') {
      const photo = data.photo;
      setFeedbackModal({
        open: true,
        slotId: targetSlotId,
        slotLabel: targetSlot.slot_name,
        photo,
        fromSlotId: data.fromSlotId,
      });
    }
  };

  const handleFeedbackConfirm = (feedbackText: string) => {
    const { photo, slotId, fromSlotId } = feedbackModal;
    if (!photo) return;
    assignPhotoToSlot(slotId, photo as any, fromSlotId);
    setFeedbackModal(prev => ({ ...prev, open: false }));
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

  const assigned = jobResult?.assigned_slots.filter(s => s.images.length > 0).length ?? 0;
  const total = jobResult?.assigned_slots.length ?? 0;

  return (
    <div className="flex flex-col h-full">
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
            Accepteer alle ≥ 90%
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
                <p className="text-sm text-carbon-500">Template: <span className="text-accent">{template.name}</span></p>
              </div>
              <UploadZone onFiles={handleFiles} disabled={isProcessing} />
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
              <ProgressIndicator status={jobStatus.status} progress={jobStatus.progress} />
            </div>
          )}

          {isProcessing && !jobStatus && (
            <div className="max-w-xl mx-auto mt-8">
              <ProgressIndicator status="uploading" progress={10} />
            </div>
          )}

          {jobResult && (
            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
              <Grid
                slots={jobResult.assigned_slots}
                slotDefs={template.slots}
                onImageClick={(photoId, slotId) => {
                  // TODO: open image detail modal
                }}
              />

              <DragOverlay>
                {activeDragData && (
                  <div className="w-20 h-16 rounded-lg overflow-hidden border-2 border-accent shadow-2xl opacity-90">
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

        {/* Sidebar */}
        {jobResult && (
          <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <div className="w-64 border-l border-carbon-700 bg-carbon-900 shrink-0 overflow-hidden flex flex-col">
              <Sidebar
                photos={jobResult.sidebar}
                threshold={90}
              />
            </div>
          </DndContext>
        )}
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
