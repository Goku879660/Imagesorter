import React, { useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { ImageIcon, CheckCircle } from 'lucide-react';
import clsx from 'clsx';
import { AssignedSlot, SlotDefinition } from '../../types';
import { ConfidenceBadge } from '../ConfidenceBadge';

interface SlotCardProps {
  slot: AssignedSlot;
  slotDef?: SlotDefinition;
  onImageClick: (photoId: string, slotId: string) => void;
}

const DraggableAssignedImage: React.FC<{
  img: AssignedSlot['images'][0];
  slotId: string;
  onImageClick: (photoId: string, slotId: string) => void;
}> = ({ img, slotId, onImageClick }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `slot-${slotId}-${img.photo_id}`,
    data: { photo: img, source: 'slot', fromSlotId: slotId },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={clsx(
        'relative rounded-lg overflow-hidden cursor-grab active:cursor-grabbing',
        isDragging && 'opacity-25'
      )}
      style={{ aspectRatio: '4/3' }}
      onClick={() => onImageClick(img.photo_id, slotId)}
    >
      <img
        src={img.thumb_url}
        alt={img.filename}
        className="w-full h-full object-cover"
        onError={(e) => {
          (e.target as HTMLImageElement).src = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150"><rect width="200" height="150" fill="#1A1D24"/><text x="100" y="75" font-family="sans-serif" font-size="12" fill="#3D4555" text-anchor="middle" dominant-baseline="middle">No preview</text></svg>')}`;
        }}
      />
      <div className="absolute bottom-1 right-1">
        <ConfidenceBadge value={img.confidence_pct} />
      </div>
      {img.is_enhanced && (
        <div className="absolute top-1 left-1">
          <span className="text-[9px] bg-accent/80 text-white px-1 py-0.5 rounded font-medium">✨</span>
        </div>
      )}
    </div>
  );
};

export const SlotCard: React.FC<SlotCardProps> = ({ slot, slotDef, onImageClick }) => {
  const { isOver, setNodeRef } = useDroppable({ id: slot.slot_id });
  const threshold = slotDef?.threshold_pct ?? 90;
  const maxImages = slotDef?.max_images ?? 1;
  const hasImages = slot.images.length > 0;
  const isFull = slot.images.length >= maxImages;

  return (
    <div
      ref={setNodeRef}
      className={clsx(
        'relative rounded-xl border transition-all duration-200 overflow-hidden group',
        'bg-carbon-800 flex flex-col',
        isOver
          ? 'border-accent ring-2 ring-accent/40 bg-accent-dim'
          : hasImages
          ? 'border-carbon-600 hover:border-carbon-500'
          : 'border-carbon-700 border-dashed hover:border-carbon-600'
      )}
      style={{ minHeight: 160 }}
    >
      {/* Slot header */}
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[10px] font-mono text-carbon-500 shrink-0">
            {String(slot.slot_index).padStart(2, '0')}
          </span>
          <span className="text-[11px] text-gray-300 font-medium truncate">{slot.slot_name}</span>
        </div>
        {maxImages > 1 && (
          <span className="text-[10px] text-carbon-500 font-mono shrink-0 ml-1">
            {slot.images.length}/{maxImages}
          </span>
        )}
      </div>

      {/* Image area */}
      <div className="flex-1 px-2 pb-2">
        {hasImages ? (
          <div className={clsx('grid gap-1', slot.images.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
            {slot.images.map((img) => (
              <DraggableAssignedImage
                key={img.photo_id}
                img={img}
                slotId={slot.slot_id}
                onImageClick={onImageClick}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full py-4 gap-2">
            <ImageIcon size={20} className="text-carbon-600" />
            <span className="text-[10px] text-carbon-600 text-center leading-tight">
              Foto ontbreekt voor<br />Positie {slot.slot_index}
            </span>
          </div>
        )}
      </div>

      {/* Drop indicator */}
      {isOver && (
        <div className="absolute inset-0 flex items-center justify-center bg-accent/10 border-2 border-accent border-dashed rounded-xl">
          <span className="text-accent text-sm font-medium">
            {isFull ? 'Loslaten om te vervangen' : 'Hier neerzetten'}
          </span>
        </div>
      )}
    </div>
  );
};

interface GridProps {
  slots: AssignedSlot[];
  slotDefs: SlotDefinition[];
  onImageClick: (photoId: string, slotId: string) => void;
}

export const Grid: React.FC<GridProps> = ({ slots, slotDefs, onImageClick }) => {
  const sorted = [...slots].sort((a, b) => a.slot_index - b.slot_index);

  return (
    <div className="grid gap-3" style={{
      gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
    }}>
      {sorted.map((slot) => (
        <SlotCard
          key={slot.slot_id}
          slot={slot}
          slotDef={slotDefs.find(s => s.slot_id === slot.slot_id)}
          onImageClick={onImageClick}
        />
      ))}
    </div>
  );
};
