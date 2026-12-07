export type XaiMethod = 'gradcampp' | 'lime' | 'occlusion' | 'shap';
export type XaiQuality = 'quick' | 'standard';

export interface XaiStatus {
  method: XaiMethod;
  display_name: string;
  status: 'queued' | 'running' | 'complete' | 'error' | 'timeout';
  progress: number;
  message: string;
  error: string | null;
  image_url: string | null;
  images: Record<string, string>;
  duration_seconds: number | null;
  supported_class: string | null;
  metadata: Record<string, unknown>;
}

export interface Prediction {
  label: 'AD' | 'CN';
  p_ad: number;
  p_cn: number;
  confidence: number;
  low_confidence: boolean;
  predicted_index: number;
  sigmoid_is_probability_of: string;
  threshold: number;
  model_input: string;
  disclaimer: string;
}

export interface JobStatus {
  job_id: string;
  filename: string;
  detected_type: 'nifti' | 'png';
  stage: 'queued' | 'preprocessing' | 'preprocessed' | 'slicing' | 'predicting' | 'ready' | 'error';
  progress: number;
  message: string;
  error: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
  is_probably_preprocessed: boolean;
  already_preprocessed: boolean;
  preprocessed_ready: boolean;
  slice_ready: boolean;
  prediction_ready: boolean;
  can_download_preprocessed: boolean;
  has_orthogonal_preview: boolean;
  timings: Record<string, number>;
  prediction: Prediction | null;
  input_info: Record<string, unknown>;
  preprocess_metadata: Record<string, unknown>;
  xai: Partial<Record<XaiMethod, XaiStatus>>;
  disclaimer: string;
}

export interface CreateJobResponse {
  job_id: string;
  filename: string;
  detected_type: 'nifti' | 'png';
  is_probably_preprocessed: boolean;
  already_preprocessed: boolean;
  stage: string;
  message: string;
  disclaimer: string;
}

export interface InspectResponse {
  draft_id: string;
  draft_suffix: string;
  filename: string;
  detected_type: 'nifti' | 'png';
  is_probably_preprocessed: boolean;
  input_info: Record<string, unknown>;
}

export interface ModelCard {
  model_name: string;
  input_shape: (number | null)[];
  output_shape: (number | null)[];
  total_params: number;
  trainable_params: number;
  data: {
    source?: string;
    input?: string;
    classes?: string[];
    label_mapping?: Record<string, unknown>;
    split?: Record<string, unknown>;
    architecture?: Record<string, unknown>;
  };
  validation: {
    epochs?: number;
    final_epoch?: Record<string, number>;
    best_val_auc_epoch?: Record<string, number>;
    classification_report?: Record<string, unknown>;
  };
  caveats: string[];
  disclaimer: string;
  shap_timeout_seconds: number;
}

export interface Health {
  status: string;
  service?: string;
  model_loaded: boolean;
  tf_version: string | null;
  keras_version: string | null;
  template_found: boolean;
  storage_dir: string;
  queue_depth: number;
  preprocess_estimate_seconds: number;
  disclaimer: string;
}

// Centralized backend base URL from Vite environment variable.
// Falls back to relative "/api" when unset (local Vite proxy or same-origin hosting).
const rawBase = (import.meta.env.VITE_API_BASE as string | undefined)?.trim() ?? '';
export const API_BASE = rawBase.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized === '/api' || normalized.startsWith('/api/')) {
    return `${API_BASE}${normalized}`;
  }
  return `${API_BASE}/api${normalized}`;
}

export function resolveApiUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

function parseErrorPayload(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (typeof record.detail === 'string') return record.detail;
    if (record.error && typeof record.error === 'object') {
      const errObj = record.error as Record<string, unknown>;
      if (typeof errObj.message === 'string') return errObj.message;
    }
    if (Array.isArray(record.detail)) {
      return record.detail
        .map((item) =>
          item && typeof item === 'object' && typeof (item as { msg?: unknown }).msg === 'string'
            ? (item as { msg: string }).msg
            : 'Invalid input'
        )
        .join(', ');
    }
  }
  return fallback;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = await response.json();
    return parseErrorPayload(payload, `${response.status} ${response.statusText}`);
  } catch {
    return `${response.status} ${response.statusText}`;
  }
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(apiUrl(url));
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as T;
}

async function send<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(url), init);
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as T;
}

function uploadWithProgress<T>(
  url: string,
  form: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  if (!onProgress || typeof XMLHttpRequest === 'undefined') {
    return send<T>(url, { method: 'POST', body: form });
  }
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl(url), true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new Error('Unexpected response format from AI backend.'));
        }
        return;
      }
      try {
        const payload = JSON.parse(xhr.responseText);
        reject(new Error(parseErrorPayload(payload, `Upload failed (${xhr.status})`)));
      } catch {
        reject(new Error(`Upload failed (${xhr.status} ${xhr.statusText})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading MRI file. Please check your connection.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was interrupted. Please try again.'));
    };

    xhr.send(form);
  });
}

export const jobsApi = {
  inspect(file: File, onProgress?: (percent: number) => void) {
    const form = new FormData();
    form.append('file', file);
    return uploadWithProgress<InspectResponse>('/inspect', form, onProgress);
  },
  createFromDraft(draft: InspectResponse, alreadyPreprocessed: boolean | null) {
    const form = new FormData();
    form.append('draft_id', draft.draft_id);
    form.append('filename', draft.filename);
    if (alreadyPreprocessed !== null) {
      form.append('already_preprocessed', alreadyPreprocessed ? 'true' : 'false');
    }
    return send<CreateJobResponse>('/jobs', { method: 'POST', body: form });
  },
  create(file: File, alreadyPreprocessed: boolean | null, onProgress?: (percent: number) => void) {
    const form = new FormData();
    form.append('file', file);
    if (alreadyPreprocessed !== null) {
      form.append('already_preprocessed', alreadyPreprocessed ? 'true' : 'false');
    }
    return uploadWithProgress<CreateJobResponse>('/jobs', form, onProgress);
  },
  get(jobId: string) {
    return getJson<JobStatus>(`/jobs/${jobId}`);
  },
  predict(jobId: string) {
    return send<JobStatus>(`/jobs/${jobId}/predict`, { method: 'POST' });
  },
  startXai(jobId: string, method: XaiMethod, quality: XaiQuality) {
    return send<XaiStatus>(`/jobs/${jobId}/xai/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quality }),
    });
  },
  delete(jobId: string) {
    return send<{ deleted: boolean }>(`/jobs/${jobId}`, { method: 'DELETE' });
  },
  sliceUrl(jobId: string) {
    return apiUrl(`/jobs/${jobId}/slice.png`);
  },
  orthogonalUrl(jobId: string) {
    return apiUrl(`/jobs/${jobId}/preview/orthogonal`);
  },
  preprocessedUrl(jobId: string) {
    return apiUrl(`/jobs/${jobId}/preprocessed.nii.gz`);
  },
};

export const metaApi = {
  health() {
    return getJson<Health>('/health');
  },
  modelCard() {
    return getJson<ModelCard>('/model-card');
  },
};
