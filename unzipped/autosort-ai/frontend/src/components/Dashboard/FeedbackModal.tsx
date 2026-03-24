import React, { useState } from 'react';
import { X } from 'lucide-react';

interface FeedbackModalProps {
  isOpen: boolean;
  onConfirm: (feedback: string) => void;
  onCancel: () => void;
  slotLabel: string;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onConfirm, onCancel, slotLabel }) => {
  const [text, setText] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-carbon-800 border border-carbon-600 rounded-2xl w-full max-w-md mx-4 p-6 animate-slide-up">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-gray-100">Optionele feedback</h3>
            <p className="text-xs text-carbon-500 mt-0.5">(opslaan voor ontwikkeling)</p>
          </div>
          <button
            onClick={onCancel}
            className="text-carbon-500 hover:text-gray-300 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-gray-400 mb-3">
          Toegewezen aan: <span className="text-accent font-medium">{slotLabel}</span>
        </p>

        <textarea
          className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-sm text-gray-200 placeholder-carbon-500 px-3 py-2.5 resize-none focus:outline-none focus:border-accent transition-colors"
          rows={3}
          placeholder="Bijv. 'Close-up koplamp, hoort in pos 20'"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />

        <div className="flex gap-2 mt-4 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
          >
            Overslaan
          </button>
          <button
            onClick={() => { onConfirm(text); setText(''); }}
            className="px-4 py-2 text-sm bg-accent hover:bg-accent-hover text-white rounded-lg font-medium transition-colors"
          >
            Opslaan
          </button>
        </div>
      </div>
    </div>
  );
};
