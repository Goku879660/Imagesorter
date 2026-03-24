/**
 * AutoSort AI — useAIProcessing hook
 * Encapsulates job polling and pipeline state for the Dashboard.
 */

import { useEffect, useRef, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';

export function useAIProcessing() {
  const {
    currentJobId,
    isProcessing,
    jobStatus,
    pollJobStatus,
    token,
  } = useAppStore();

  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Start polling when a job is active
  useEffect(() => {
    if (currentJobId && isProcessing) {
      pollJobStatus(currentJobId);
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [currentJobId, isProcessing, pollJobStatus]);

  const stageFromStatus = useCallback((status: string): number => {
    switch (status) {
      case 'uploading':   return 0;
      case 'processing':  return 2;
      case 'done':        return 4;
      case 'failed':      return 4;
      default:            return 0;
    }
  }, []);

  const progressLabel = useCallback((status: string): string => {
    switch (status) {
      case 'uploading':  return 'Uploading…';
      case 'processing': return 'Classifying & matching…';
      case 'done':       return 'Klaar';
      case 'failed':     return 'Mislukt';
      default:           return '';
    }
  }, []);

  return {
    isProcessing,
    jobStatus,
    currentJobId,
    stage: jobStatus ? stageFromStatus(jobStatus.status) : 0,
    progressLabel: jobStatus ? progressLabel(jobStatus.status) : '',
    progress: jobStatus?.progress ?? 0,
  };
}
