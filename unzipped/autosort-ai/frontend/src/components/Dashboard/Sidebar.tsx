import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import clsx from 'clsx';
import { SidebarPhoto } from '../../types';
import { ConfidenceBadge } from '../ConfidenceBadge';

interface DraggablePhotoProps {
  photo: SidebarPhoto;
  threshold: number;
}

const DraggablePhoto: React.FC<DraggablePhotoProps> = ({ photo, threshold }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `sidebar-${photo.photo_id}`,
    data: { photo, source: 'sidebar' },
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    zIndex: 1000,
  } : undefined;

  const topConf = photo.top_predictions[0]?.confidence_pct ?? 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={clsx(
        'group relative rounded-lg overflow-hidden cursor-grab active:cursor-grabbing',
        'border transition-all duration-150',
        isDragging
          ? 'border-accent opacity-20 scale-95'
          : 'border-carbon-700 hover:border-carbon-500'
      )}
    >
      <div className="relative" style={{ aspectRatio: '4/3' }}>
        <img
          src={photo.thumb_url}
          alt={photo.filename}
          className="w-full h-full object-cover"
          draggable={false}
          onError={(e) => {
            (e.target as HTMLImageElement).src = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150"><rect width="200" height="150" fill="#1A1D24"/></svg>')}`;
          }}
        />
        <div className="absolute bottom-1 right-1">
          <ConfidenceBadge value={topConf} />
        </div>
      </div>
      <div className="px-2 py-1.5 bg-carbon-800">
        <p className="text-[10px] text-gray-400 truncate">{photo.filename}</p>
        {photo.top_predictions[0] && (
          <p className="text-[9px] text-carbon-500 truncate mt-0.5">
            Beste: Pos {photo.top_predictions[0].slot_id.slice(-2)}
          </p>
        )}
      </div>
    </div>
  );
};

interface SidebarProps {
  photos: SidebarPhoto[];
  threshold?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ photos, threshold = 90 }) => {
  const sorted = [...photos].sort((a, b) => {
    const aMax = Math.max(...a.top_predictions.map(p => p.confidence_pct), 0);
    const bMax = Math.max(...b.top_predictions.map(p => p.confidence_pct), 0);
    return bMax - aMax;
  });

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-carbon-700">
        <h3 className="text-sm font-semibold text-gray-200">
          Onzekere foto's (&lt; {threshold}%) &amp; overige
        </h3>
        <p className="text-[11px] text-carbon-500 mt-0.5">{photos.length} foto's</p>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2">
            <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center">
              <span className="text-success text-sm">✓</span>
            </div>
            <p className="text-[11px] text-carbon-500 text-center">Alle foto's zijn toegewezen</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {sorted.map((photo) => (
              <DraggablePhoto key={photo.photo_id} photo={photo} threshold={threshold} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
