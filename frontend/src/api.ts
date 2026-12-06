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
  model_loaded: boolean;
  tf_version: string | null;
  keras_version: string | null;
  template_found: boolean;
  storage_dir: string;
  queue_depth: number;
  preprocess_estimate_seconds: number;
  disclaimer: string;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = await response.json();
    if (typeof payload?.detail === 'string') return payload.detail;
    if (typeof payload?.error?.message === 'string') return payload.error.message;
    if (Array.isArray(payload?.detail)) {
      return payload.detail.map((item: { msg?: string }) => item.msg ?? 'Invalid input').join(', ');
    }
    return JSON.stringify(payload);
  } catch {
    return `${response.status} ${response.statusText}`;
  }
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(`/api${url}`);
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as T;
}

async function send<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(`/api${url}`, init);
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as T;
}

export const jobsApi = {
  inspect(file: File) {
    const form = new FormData();
    form.append('file', file);
    return send<InspectResponse>('/inspect', { method: 'POST', body: form });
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
  create(file: File, alreadyPreprocessed: boolean | null) {
    const form = new FormData();
    form.append('file', file);
    if (alreadyPreprocessed !== null) {
      form.append('already_preprocessed', alreadyPreprocessed ? 'true' : 'false');
    }
    return send<CreateJobResponse>('/jobs', { method: 'POST', body: form });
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
    return `/api/jobs/${jobId}/slice.png`;
  },
  orthogonalUrl(jobId: string) {
    return `/api/jobs/${jobId}/preview/orthogonal`;
  },
  preprocessedUrl(jobId: string) {
    return `/api/jobs/${jobId}/preprocessed.nii.gz`;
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
