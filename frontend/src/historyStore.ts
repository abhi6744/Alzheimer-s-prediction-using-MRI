import type { JobStatus, XaiMethod } from './api';

export interface HistoryRecord {
  job_id: string;
  filename: string;
  detected_type: 'nifti' | 'png';
  already_preprocessed: boolean;
  label: 'AD' | 'CN';
  p_ad: number;
  p_cn: number;
  confidence: number;
  low_confidence: boolean;
  created_at: string;
  xai_methods: XaiMethod[];
  timings: Record<string, number>;
}

const STORAGE_KEY = 'neurovision_analysis_history_v1';

export function loadHistory(): HistoryRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveJobToHistory(job: JobStatus): HistoryRecord[] {
  if (!job.prediction_ready || !job.prediction) return loadHistory();
  const existing = loadHistory().filter((item) => item.job_id !== job.job_id);
  const completedXai = (Object.keys(job.xai) as XaiMethod[]).filter(
    (m) => job.xai[m]?.status === 'complete'
  );
  const entry: HistoryRecord = {
    job_id: job.job_id,
    filename: job.filename,
    detected_type: job.detected_type,
    already_preprocessed: job.already_preprocessed,
    label: job.prediction.label,
    p_ad: job.prediction.p_ad,
    p_cn: job.prediction.p_cn,
    confidence: job.prediction.confidence,
    low_confidence: job.prediction.low_confidence,
    created_at: job.created_at,
    xai_methods: completedXai,
    timings: job.timings,
  };
  const updated = [entry, ...existing].slice(0, 100);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function removeHistoryItem(jobId: string): HistoryRecord[] {
  const updated = loadHistory().filter((item) => item.job_id !== jobId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function clearHistory(): HistoryRecord[] {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return [];
}
