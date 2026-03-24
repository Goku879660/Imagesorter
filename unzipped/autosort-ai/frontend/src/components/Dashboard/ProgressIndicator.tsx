import React from 'react';
import clsx from 'clsx';

const STAGES = ['Uploading', 'Classifying', 'Matching', 'Enhancing', 'Done'] as const;

interface ProgressBarProps {
  status: string;
  progress: number;
}

function stageFromStatus(status: string): number {
  if (status === 'uploading') return 0;
  if (status === 'processing') return 2;
  if (status === 'done') return 4;
  return 0;
}

export const ProgressIndicator: React.FC<ProgressBarProps> = ({ status, progress }) => {
  const currentStage = stageFromStatus(status);

  return (
    <div className="bg-carbon-800 rounded-xl border border-carbon-700 p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-200">Verwerking bezig…</h3>
        <span className="text-sm font-mono text-accent">{progress}%</span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-carbon-700 rounded-full overflow-hidden mb-5">
        <div
          className="h-full bg-accent rounded-full transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Stages */}
      <div className="flex items-center gap-1">
        {STAGES.map((stage, i) => (
          <React.Fragment key={stage}>
            <div className="flex flex-col items-center gap-1.5">
              <div className={clsx(
                'w-2 h-2 rounded-full transition-all duration-300',
                i < currentStage ? 'bg-success' :
                i === currentStage ? 'bg-accent animate-pulse-slow' :
                'bg-carbon-600'
              )} />
              <span className={clsx(
                'text-[10px] font-medium whitespace-nowrap',
                i <= currentStage ? 'text-gray-400' : 'text-carbon-600'
              )}>
                {stage}
              </span>
            </div>
            {i < STAGES.length - 1 && (
              <div className={clsx(
                'flex-1 h-px mb-3 transition-colors',
                i < currentStage ? 'bg-success/50' : 'bg-carbon-700'
              )} />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
