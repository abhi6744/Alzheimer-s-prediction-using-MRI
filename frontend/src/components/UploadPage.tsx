import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Box,
  CheckCircle2,
  FileImage,
  FileScan,
  HelpCircle,
  Loader2,
  Lock,
  UploadCloud,
  X,
} from 'lucide-react';
import { jobsApi } from '../api';
import type { InspectResponse } from '../api';
import type { ConnectionState } from './Navbar';
import { triggerHaptic } from '../utils/haptics';

const MAX_BYTES = 300 * 1024 * 1024;

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function isSupported(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.nii') || lower.endsWith('.nii.gz') || lower.endsWith('.png');
}

interface UploadPageProps {
  onStart: (draft: InspectResponse, alreadyPreprocessed: boolean | null) => Promise<void>;
  connectionState?: ConnectionState;
  onRetryConnection?: () => void;
}

export const UploadPage = ({ onStart, connectionState = 'connected', onRetryConnection }: UploadPageProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<InspectResponse | null>(null);
  const [preprocessed, setPreprocessed] = useState<boolean>(false);
  const [inspecting, setInspecting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const reset = () => {
    setFile(null);
    setDraft(null);
    setError(null);
    setPreprocessed(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (candidate: File) => {
    setError(null);
    setDraft(null);
    if (!isSupported(candidate.name)) {
      triggerHaptic('warning');
      setError('Choose a .nii, .nii.gz, or .png file.');
      return;
    }
    if (candidate.size > MAX_BYTES) {
      triggerHaptic('warning');
      setError('That file is larger than the 300 MB limit.');
      return;
    }
    triggerHaptic('select');
    setFile(candidate);
    setInspecting(true);
    setUploadProgress(0);
    try {
      const inspected = await jobsApi.inspect(candidate, (pct) => setUploadProgress(pct));
      setDraft(inspected);
      setPreprocessed(inspected.detected_type === 'nifti' ? inspected.is_probably_preprocessed : false);
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Could not inspect this file.');
      setFile(null);
    } finally {
      setInspecting(false);
    }
  };

  const start = async () => {
    if (!draft) return;
    triggerHaptic('select');
    setSubmitting(true);
    setError(null);
    try {
      await onStart(draft, draft.detected_type === 'nifti' ? preprocessed : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the job.');
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Upload Brain MRI</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a 3D T1 MRI (.nii / .nii.gz) or a preprocessed 2D axial mid-slice (.png)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
          aria-expanded={showHelp}
        >
          <HelpCircle className="w-4 h-4 text-blue-700" /> Accepted formats
        </button>
      </div>

      {showHelp && (
        <div className="card p-5 text-xs text-slate-600 space-y-2 bg-blue-50/50 border-blue-100">
          <p className="font-bold text-slate-900">What files are accepted</p>
          <p>
            <strong>3D T1 NIfTI (.nii / .nii.gz):</strong> Validated by magic bytes and 3D shape.
            Raw volumes run ANTsPyNet brain extraction + SyN registration to MNI152; already-preprocessed
            volumes skip straight to slicing.
          </p>
          <p>
            <strong>2D Slice (.png):</strong> Must be a grayscale axial mid-slice produced with the
            project recipe (<code>data[:, :, shape[2]//2]</code> → <code>np.rot90</code> → min–max
            to uint8 → <code>224×224</code>). Colour screenshots are rejected.
          </p>
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const dropped = event.dataTransfer.files?.[0];
          if (dropped) void handleFile(dropped);
        }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Upload MRI file"
        className={`card border-2 border-dashed p-10 sm:p-14 text-center cursor-pointer transition-all ${
          dragging
            ? 'border-blue-600 bg-blue-50/70 scale-[1.01]'
            : 'border-slate-300 bg-white hover:border-blue-500 hover:bg-slate-50/60'
        }`}
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center">
          <UploadCloud className="w-7 h-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Drag &amp; drop your MRI file here
        </h2>
        <p className="mt-1 text-sm font-medium text-blue-700">or click to browse</p>
        <p className="mt-3 text-xs text-slate-500">
          Supported formats: .nii, .nii.gz (3D T1 MRI) and .png (2D slice) · Max file size: 300 MB
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".nii,.nii.gz,.png,image/png"
          className="hidden"
          onClick={(e) => e.stopPropagation()}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen) void handleFile(chosen);
          }}
        />
      </div>

      {/* Format cards */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">3D MRI (.nii / .nii.gz)</p>
            <p className="mt-1 text-xs text-slate-600 leading-5">
              Runs full preprocessing pipeline (brain extraction, SyN MNI152 registration,
              min–max normalization) unless marked already preprocessed.
            </p>
          </div>
        </div>
        <div className="card p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0">
            <FileImage className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">2D Slice (.png)</p>
            <p className="mt-1 text-xs text-slate-600 leading-5">
              Skips 3D preprocessing and runs directly for AD vs CN prediction and XAI
              visualization.
            </p>
          </div>
        </div>
      </div>

      {connectionState === 'disconnected' && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>AI services are currently unavailable. Please try again later.</span>
          {onRetryConnection && (
            <button
              type="button"
              onClick={onRetryConnection}
              className="rounded-lg bg-white border border-amber-300 px-3 py-1 font-semibold hover:bg-amber-100/60"
            >
              Retry Connection
            </button>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-700" />
          <span>{error}</span>
        </div>
      )}

      {file && (
        <div className="card p-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
              {draft?.detected_type === 'png' ? (
                <FileImage className="w-5 h-5" />
              ) : (
                <FileScan className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 truncate">{file.name}</p>
              <p className="text-xs text-slate-500">
                {humanSize(file.size)}
                {inspecting && ' · validating content…'}
                {draft && ` · detected ${draft.detected_type.toUpperCase()}`}
              </p>
            </div>
            <button
              type="button"
              onClick={reset}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Remove file"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {inspecting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-blue-700">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Uploading &amp; validating MRI…
                </span>
                <span className="font-semibold">{uploadProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full nv-gradient-bg transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {draft && (
            <>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <Info label="Type" value={draft.detected_type.toUpperCase()} />
                <Info
                  label="Shape"
                  value={
                    Array.isArray(draft.input_info.shape)
                      ? (draft.input_info.shape as number[]).join(' × ')
                      : draft.detected_type === 'png'
                        ? `${String(draft.input_info.width)} × ${String(draft.input_info.height)}`
                        : '—'
                  }
                />
                <Info
                  label="Value range"
                  value={
                    draft.input_info.min !== undefined && draft.input_info.max !== undefined
                      ? `${Number(draft.input_info.min).toFixed(2)} .. ${Number(draft.input_info.max).toFixed(2)}`
                      : '0 .. 255'
                  }
                />
              </div>

              {draft.detected_type === 'nifti' ? (
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preprocessed}
                    onChange={(e) => setPreprocessed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-blue-700"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">
                      Already preprocessed
                      {draft.is_probably_preprocessed && (
                        <span className="ml-2 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                          Suggested by heuristic
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-slate-600">
                      {draft.is_probably_preprocessed
                        ? 'This volume matches MNI152 (182×218×182, 1 mm, 0..1). Uncheck to run full 3D preprocessing anyway.'
                        : 'Leave unchecked to run ANTsPyNet brain extraction + SyN registration (~6–7 min on CPU).'}
                    </p>
                  </div>
                </label>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
                  <CheckCircle2 className="w-4 h-4 text-teal-700 flex-shrink-0 mt-0.5" />
                  <span>
                    PNG slices must be produced with the same axial mid-slice recipe (
                    <code>shape[2]//2</code>, <code>rot90</code>, <code>224×224</code>) or results
                    are unreliable.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Lock className="w-3.5 h-3.5" /> Local processing only · auto-deleted after 1 hour
                </span>
                <button
                  type="button"
                  onClick={() => void start()}
                  disabled={submitting || connectionState === 'disconnected'}
                  className="btn-primary inline-flex items-center gap-2 text-sm shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Starting…
                    </>
                  ) : (
                    <>
                      Run screening <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const Info = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">{label}</p>
    <p className="mt-1 font-bold text-slate-900">{value}</p>
  </div>
);
