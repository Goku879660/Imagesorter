import React, { useCallback, useState } from 'react';
import { Upload, FolderOpen } from 'lucide-react';
import clsx from 'clsx';

interface UploadZoneProps {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}

export const UploadZone: React.FC<UploadZoneProps> = ({ onFiles, disabled }) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;

    const files: File[] = [];
    const items = e.dataTransfer.items;

    if (items) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file && file.type.startsWith('image/')) {
            files.push(file);
          }
        }
      }
    }

    if (files.length > 0) onFiles(files);
  }, [onFiles, disabled]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(f => f.type.startsWith('image/'));
    if (files.length > 0) onFiles(files);
  }, [onFiles]);

  return (
    <label
      className={clsx(
        'relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed cursor-pointer transition-all duration-200 py-12 px-8',
        isDragging
          ? 'border-accent bg-accent-dim scale-[1.01]'
          : 'border-carbon-600 bg-carbon-800 hover:border-carbon-500 hover:bg-carbon-700',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <input
        type="file"
        className="hidden"
        multiple
        accept="image/*"
        onChange={handleFileInput}
        disabled={disabled}
      />
      <div className={clsx(
        'w-14 h-14 rounded-2xl flex items-center justify-center mb-4 transition-colors',
        isDragging ? 'bg-accent text-white' : 'bg-carbon-700 text-carbon-500'
      )}>
        {isDragging ? <Upload size={24} /> : <FolderOpen size={24} />}
      </div>
      <p className="text-sm font-medium text-gray-300 text-center leading-relaxed">
        Sleep hier de map met foto's van één auto
      </p>
      <p className="text-xs text-carbon-500 mt-1">(1 auto per map)</p>
      <p className="text-[11px] text-carbon-600 mt-3">of klik om bestanden te selecteren</p>
    </label>
  );
};
