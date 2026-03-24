import React from 'react';
import clsx from 'clsx';

interface ConfidenceBadgeProps {
  value: number;
  size?: 'sm' | 'md';
}

export const ConfidenceBadge: React.FC<ConfidenceBadgeProps> = ({ value, size = 'sm' }) => {
  const color = value >= 90
    ? 'bg-success/20 text-success border border-success/30'
    : value >= 80
    ? 'bg-warning/20 text-warning border border-warning/30'
    : 'bg-danger/20 text-danger border border-danger/30';

  return (
    <span className={clsx(
      'inline-flex items-center rounded font-mono font-medium',
      size === 'sm' ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2 py-1',
      color
    )}>
      {value.toFixed(1)}%
    </span>
  );
};
